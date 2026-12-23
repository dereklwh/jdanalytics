import datetime
from unittest import mock

import httpx
import pytest
import requests
from postgrest.exceptions import APIError

import checks
import pipeline
import transforms
from fake_nhl import GAMES, SEASON, FakeNHL, players_of
from scrapers import nhl_api
from store import KEYS, SnapshotStore, SupabaseStore

FIRST, SECOND = GAMES
HOME_SCORER, AWAY_GOALIE = players_of("T00")[0], players_of("T01")[-1]


def club_row(**totals):
    return {"firstName": {"default": "Corey"}, "lastName": {"default": "Perry"}, "positionCode": "R", **totals}


def test_traded_skater_totals_are_summed_oldest_team_first():
    clubs = {
        "TBL": {"skaters": [{"playerId": 1, **club_row(
            gamesPlayed=20, goals=5, assists=5, points=10, shots=30, powerPlayGoals=2,
            avgTimeOnIcePerGame=900.0, faceoffWinPctg=0.5)}]},
        "LAK": {"skaters": [{"playerId": 1, **club_row(
            gamesPlayed=60, goals=10, assists=17, points=27, shots=70, powerPlayGoals=3,
            avgTimeOnIcePerGame=780.0, faceoffWinPctg=0.2)}]},
    }
    games = [
        {"player_id": 1, "team_abbrev": "TBL", "game_date": "2026-03-10", "pp_points": 4, "sh_points": 0},
        {"player_id": 1, "team_abbrev": "LAK", "game_date": "2025-10-08", "pp_points": 9, "sh_points": 0},
    ]
    stints = pipeline.stints_by_player(clubs, "skaters", games)[1]
    games += [{**games[1], "pp_points": 0}] * 78  # one row per game played

    row = transforms.skater_season_row(1, 20252026, stints, games, (7, 31), "R")

    assert row["team_abbrev"] == "LAK,TBL"
    assert (row["games_played"], row["goals"], row["points"], row["shots"]) == (80, 15, 37, 100)
    assert (row["pp_points"], row["ev_points"], row["ev_goals"]) == (13, 24, 10)
    assert (row["shooting_pct"], row["faceoff_win_pct"], row["toi_per_game"]) == (0.15, 0.225806, 810.0)
    # One team: the NHL's own percentage is used as is.
    single = transforms.skater_season_row(1, 20252026, stints[:1], games, (7, 31), "R")
    assert single["faceoff_win_pct"] == 0.2
    # The NHL serves an empty log for the odd player: the split is unknown, not zero.
    unlogged = transforms.skater_season_row(1, 20252026, stints, [], (7, 31), "R")
    assert (unlogged["points"], unlogged["pp_points"], unlogged["ev_points"]) == (37, None, None)


class Crash(Exception):
    pass


class CrashingStore(SnapshotStore):
    """Dies instead of making its nth write."""

    def __init__(self, directory, crash_at):
        super().__init__(directory)
        self.writes_left = crash_at

    def _write(self):
        self.writes_left -= 1
        if not self.writes_left:
            raise Crash

    def upsert(self, table, rows):
        self._write()
        super().upsert(table, rows)

    def delete(self, table, rows):
        self._write()
        super().delete(table, rows)


@pytest.fixture
def run(tmp_path, monkeypatch):
    """run(nhl, store, on="2026-10-10"): one daily job against the fake NHL; returns its exit code."""
    monkeypatch.setattr(nhl_api, "CACHE_DIR", tmp_path / "cache")
    monkeypatch.setattr(nhl_api, "FRESH_SECONDS", 0)

    def run(nhl, store, on="2026-10-10"):
        class Today(datetime.date):
            @classmethod
            def today(cls):
                return datetime.date.fromisoformat(on)

        monkeypatch.setattr(nhl_api, "_request", nhl)
        monkeypatch.setattr(pipeline, "date", Today)
        nhl_api.forget("*/*", "*/*/*", "*/*/*/*", "*/*/*/*/*")
        try:
            pipeline.run_pipeline(store, [SEASON], SEASON)
        except SystemExit as stopped:
            return stopped.code
        return 0

    return run


def tables(store):
    fresh = SnapshotStore(store.directory)
    return {table: fresh.read(table) for table in KEYS}


def copy_tables(source, directory):
    if source:
        for table, rows in tables(source).items():
            SnapshotStore(directory).upsert(table, rows)


def corrected_nhl(finished):
    """The NHL after rescoring a save in the first game: another shooter, under a new event id."""
    def rescore(payload):
        moved = {"eventId": 7, "details": {**payload["plays"][3]["details"], "shootingPlayerId": players_of("T00")[3]}}
        return {**payload, "plays": [{**p, **moved} if p["eventId"] == 4 else p for p in payload["plays"]]}

    nhl = FakeNHL(finished)
    nhl.overrides[f"gamecenter/{FIRST}/play-by-play"] = rescore
    return nhl


def scratched_nhl(finished):
    """The NHL after taking a skater out of the first game."""
    nhl = FakeNHL(finished)
    nhl.scratched = {(players_of("T00")[5], FIRST)}
    return nhl


def row(store, table, **match):
    return next(r for r in tables(store)[table] if all(r[k] == v for k, v in match.items()))


def test_load_stopped_at_any_write_ends_like_a_clean_load(tmp_path, run):
    clean = SnapshotStore(tmp_path / "clean")
    assert run(FakeNHL({FIRST, SECOND}), clean) == 0
    opening = SnapshotStore(tmp_path / "opening")
    assert run(FakeNHL({FIRST}), opening, on="2026-10-08") == 0

    corrected = SnapshotStore(tmp_path / "corrected")
    assert run(corrected_nhl({FIRST}), corrected, on="2026-10-08") == 0
    removal = SnapshotStore(tmp_path / "removal")
    copy_tables(clean, removal.directory)
    assert run(scratched_nhl({FIRST, SECOND}), removal, on="2026-10-20") == 0
    scenarios = {  # start, the NHL from then on, the day of the run that dies, the right answer
        "first load": (None, FakeNHL, {FIRST, SECOND}, "2026-10-10", clean),
        "new night": (opening, FakeNHL, {FIRST, SECOND}, "2026-10-10", clean),
        "correction": (opening, corrected_nhl, {FIRST}, "2026-10-08", corrected),
        "removal": (clean, scratched_nhl, {FIRST, SECOND}, "2026-10-20", removal),
    }
    for name, (start, nhl, finished, day, right) in scenarios.items():
        for crash_at in range(1, 30):
            store = CrashingStore(tmp_path / f"{name}-{crash_at}", crash_at)
            copy_tables(start, store.directory)
            try:
                run(nhl(finished), store, on=day)
            except Crash:
                # The next good run may be days later, past the recheck window. A correction that never
                # started landing is the one exception: it needs a run inside the window.
                untouched = name == "correction" and tables(store)["shots"] == tables(start)["shots"]
                again = "2026-10-09" if untouched else "2026-10-20"
                assert run(nhl(finished), SnapshotStore(store.directory), on=again) == 0
                assert tables(store) == tables(right), f"{name}: crash at write {crash_at}"
            else:
                assert tables(store) == tables(right), name
                break
        assert crash_at > 5

    # What a clean load of the fake world must say.
    season = row(clean, "player_season_stats", player_id=HOME_SCORER)
    assert (season["games_played"], season["goals"], season["pp_points"], season["sh_points"]) == (2, 3, 1, 1)
    team = row(clean, "team_metrics", team_abbrev="T00")["values"]
    # Three goals from a few chances, so the signs hold whatever the xG model says.
    assert team["gax"] > 0 > team["gsax"]
    assert row(clean, "player_game_metrics", player_id=AWAY_GOALIE, game_id=FIRST)["gsax"] < 0
    assert row(clean, "player_edge", player_id=HOME_SCORER)["data"]["distance_60"] == 10.0


def cut_log(payload):
    return {"gameLog": payload["gameLog"][1:]}


def late_log(payload):
    return {"gameLog": payload["gameLog"][:-1]}


def empty_plays(payload):
    return {**payload, "plays": []}


def lost(payload):
    raise requests.HTTPError("404", response=mock.Mock(status_code=404))


def no_save(payload):
    return {**payload, "plays": [p for p in payload["plays"] if p["typeDescKey"] != "shot-on-goal"]}


def fewer_games_played(payload):
    return {"standings": [{**payload["standings"][0], "gamesPlayed": 0}, *payload["standings"][1:]]}


def broken(payload):
    raise requests.HTTPError("500", response=mock.Mock(status_code=500))


@pytest.mark.parametrize("path, damage", [
    (f"edge/skater-detail/{HOME_SCORER}/{SEASON}/2", broken),  # the last thing fetched
    ("club-stats/T00/20262027/2", lambda p: {"skaters": [], "goalies": []}),
    ("standings/now", lambda p: {"standings": p["standings"][1:]}),
    ("standings/now", fewer_games_played),
    ("schedule/2026-10-07", lambda p: {**p, "gameWeek": p["gameWeek"][1:]}),  # a played game
])
def test_failed_or_partial_season_response_writes_nothing(tmp_path, run, path, damage):
    store = SnapshotStore(tmp_path / "store")
    assert run(FakeNHL({FIRST}), store, on="2026-10-08") == 0
    before = tables(store)

    nhl = FakeNHL({FIRST, SECOND})
    nhl.overrides[path] = damage
    with pytest.raises((RuntimeError, requests.HTTPError)):
        run(nhl, store)

    assert tables(store) == before


@pytest.mark.parametrize("path, damage", [
    (f"player/{HOME_SCORER}/game-log/{SEASON}/2", cut_log),
    (f"player/{HOME_SCORER}/game-log/{SEASON}/2", late_log),
    (f"player/{HOME_SCORER}/landing", lambda p: {k: v for k, v in p.items() if k != "careerTotals"}),
    (f"edge/skater-detail/{HOME_SCORER}/{SEASON}/2", lost),
    (f"gamecenter/{SECOND}/play-by-play", empty_plays),
    (f"gamecenter/{SECOND}/play-by-play", no_save),
    (f"gamecenter/{SECOND}/right-rail", lambda p: {}),
])
def test_partial_response_fails_the_run_and_keeps_good_rows(tmp_path, run, path, damage):
    store, clean = SnapshotStore(tmp_path / "store"), SnapshotStore(tmp_path / "clean")
    nhl = FakeNHL({FIRST})
    assert run(nhl, store, on="2026-10-08") == 0
    before = tables(store)

    nhl = FakeNHL({FIRST, SECOND})
    nhl.overrides[path] = damage
    assert run(nhl, store) == 1

    assert row(store, "player_game_stats", player_id=HOME_SCORER, game_id=FIRST)
    # A newer total is taken even when the log hasn't caught up to say how the points were scored.
    season = row(store, "player_season_stats", player_id=HOME_SCORER)
    assert (season["pp_points"] is None) is (damage is late_log)
    assert len(tables(store)["shots"]) >= len(before["shots"])
    stored_career = row(store, "players", player_id=HOME_SCORER)["career"]
    assert stored_career["totals"]["games_played"] >= 1
    assert row(store, "player_edge", player_id=HOME_SCORER)["data"]["max_speed"] == 22.5

    assert run(FakeNHL({FIRST, SECOND}), store) == 0
    assert run(FakeNHL({FIRST, SECOND}), clean) == 0
    assert tables(store) == tables(clean)


def test_empty_schedule_is_an_error_not_an_off_season(tmp_path, run):
    nhl = FakeNHL(set())
    nhl.overrides["schedule/2026-10-07"] = lambda p: {**p, "gameWeek": []}
    with pytest.raises(RuntimeError, match="no schedule"):
        run(nhl, SnapshotStore(tmp_path))


def test_unplayed_game_that_leaves_the_schedule_is_dropped(tmp_path, run):
    store = SnapshotStore(tmp_path)
    assert run(FakeNHL({FIRST}), store, on="2026-10-08") == 0

    nhl = FakeNHL({FIRST})
    nhl.overrides["schedule/2026-10-07"] = lambda p: {
        **p, "gameWeek": [w for w in p["gameWeek"] if w["games"][0]["id"] != SECOND]
    }
    assert run(nhl, store, on="2026-10-08") == 0

    ids = [g["game_id"] for g in tables(store)["games"]]
    assert FIRST in ids and SECOND not in ids

    nhl.overrides["schedule/2026-10-07"] = lambda p: {**p, "gameWeek": p["gameWeek"][:-6]}
    with pytest.raises(RuntimeError, match="6 unplayed games"):
        run(nhl, store, on="2026-10-08")
    assert [g["game_id"] for g in tables(store)["games"]] == ids


@pytest.mark.parametrize("pregame_roster", [False, True])
def test_day_old_club_stats_and_logs_delete_nothing(tmp_path, run, pregame_roster):
    store = SnapshotStore(tmp_path)
    assert run(FakeNHL({FIRST, SECOND}), store) == 0
    before = tables(store)

    nhl, yesterday = FakeNHL({FIRST, SECOND}), FakeNHL({FIRST})
    stale = [f"club-stats/T00/{SEASON}/2"] + [f"player/{i}/game-log/{SEASON}/2" for i in players_of("T00")]
    for path in stale:
        nhl.overrides[path] = lambda p, path=path: yesterday.payload(path.split("/"))
    if pregame_roster:
        nhl.overrides[f"gamecenter/{SECOND}/play-by-play"] = lambda p: {**p, "rosterSpots": []}
    assert run(nhl, store, on="2026-10-20") == 1

    after = tables(store)
    for table in ("player_game_stats", "goalie_game_stats", "player_game_metrics",
                  "player_season_stats", "goalie_season_stats"):
        assert after[table] == before[table], table


def test_player_who_never_had_a_game_log_only_warns_and_keeps_counting(tmp_path, run, capsys):
    player_id = players_of("T01")[1]  # a helper on one goal in the second game
    store = SnapshotStore(tmp_path)

    def season_after(finished, on, club=lambda p: p, exit_code=0):
        nhl = FakeNHL(finished)
        nhl.overrides[f"player/{player_id}/game-log/{SEASON}/2"] = lambda p: {"gameLog": []}
        nhl.overrides[f"club-stats/T01/{SEASON}/2"] = club
        assert run(nhl, store, on=on) == exit_code
        season = row(store, "player_season_stats", player_id=player_id)
        return season["games_played"], season["points"], season["pp_points"]

    def late_assist(payload):
        skaters = [{**s, "assists": 1, "points": 1} if s["playerId"] == player_id else s for s in payload["skaters"]]
        return {**payload, "skaters": skaters}

    assert season_after({FIRST}, "2026-10-08") == (1, 0, 0)
    assert "never served this player's game log" in capsys.readouterr().out
    assert season_after({FIRST}, "2026-10-08", late_assist) == (1, 1, None)
    assert season_after({FIRST, SECOND}, "2026-10-10") == (2, 1, None)
    yesterday = FakeNHL({FIRST}).payload(["club-stats", "T01"])
    assert season_after({FIRST, SECOND}, "2026-10-10", lambda p: yesterday, exit_code=1) == (2, 1, None)
    assert not (tmp_path / "cache" / f"player/{player_id}/game-log/{SEASON}/2.json.gz").exists()

    listed = lambda n: {"T00": {"skaters": [{"playerId": i, "gamesPlayed": 1} for i in range(n)], "goalies": []}}  # noqa: E731
    assert [len(checks.find_gaps([], [], [], listed(n))) for n in (3, 4)] == [0, 4]


@pytest.mark.parametrize("stored_total, past_games, total, refused", [
    (102, 99, 101, False),  # the NHL took one game back, and both figures say so
    (101, 99, 100, False),  # the same while the total still trails the latest game
    (102, 99, 102, True),  # a season row lost it but the total didn't
    (102, 90, 92, True),  # too much to be a correction
])
def test_past_season_correction_is_accepted_only_when_small_and_consistent(stored_total, past_games, total, refused):
    def career(past, total):
        rows = [{"season_id": 20252026, "games_played": past}, {"season_id": SEASON, "games_played": 2}]
        return {"totals": {"games_played": total}, "seasons": rows}

    assert checks.career_shrank(career(past_games, total), career(100, stored_total), SEASON, 2) is refused


def test_missing_per_game_rows_are_rebuilt_for_an_already_loaded_game(tmp_path, run):
    store = SnapshotStore(tmp_path / "store")
    assert run(FakeNHL({FIRST}), store, on="2026-10-08") == 0
    before = tables(store)
    store.delete("player_game_metrics", [{"player_id": HOME_SCORER, "game_id": FIRST}])

    assert run(FakeNHL({FIRST}), store, on="2026-10-20") == 0

    assert tables(store) == before


@pytest.mark.parametrize("player_id, loaded", [
    (players_of("T00")[5], {FIRST}),  # their only game: the log comes back empty
    (players_of("T00")[5], {FIRST, SECOND}),
    (players_of("T00")[-1], {FIRST, SECOND}),  # a goalie
])
def test_player_the_nhl_takes_out_of_a_game_loses_those_rows(tmp_path, run, player_id, loaded):
    store = SnapshotStore(tmp_path / "store")
    assert run(FakeNHL(loaded), store) == 0

    nhl = FakeNHL(loaded)
    nhl.scratched = {(player_id, FIRST)}
    assert run(nhl, store, on="2026-10-20") == 0

    left = [
        r["game_id"]
        for table in ("player_game_stats", "goalie_game_stats", "player_game_metrics")
        for r in tables(store)[table] if r["player_id"] == player_id
    ]
    assert FIRST not in left and len(left) == 2 * (len(loaded) - 1)


def test_removal_waits_for_club_stats_to_agree(tmp_path, run):
    player_id = players_of("T00")[5]
    store = SnapshotStore(tmp_path)
    assert run(FakeNHL({FIRST, SECOND}), store) == 0
    before = tables(store)

    nhl = FakeNHL({FIRST, SECOND})
    nhl.scratched = {(player_id, FIRST)}
    nhl.overrides[f"club-stats/T00/{SEASON}/2"] = lambda p: FakeNHL({FIRST, SECOND}).payload(["club-stats", "T00"])
    assert run(nhl, store) == 1

    for table in ("player_game_stats", "player_game_metrics"):
        assert tables(store)[table] == before[table]

    # Club stats agreeing with a log that never had the second game is not a removal.
    short, nhl = SnapshotStore(tmp_path / "short"), FakeNHL({FIRST, SECOND})
    nhl.overrides[f"player/{player_id}/game-log/{SEASON}/2"] = lambda p: {"gameLog": p["gameLog"][:1]}
    assert run(nhl, short) == 1
    nhl.overrides[f"club-stats/T00/{SEASON}/2"] = lambda p: FakeNHL({FIRST}).payload(["club-stats", "T00"])
    assert run(nhl, short) == 1
    assert row(short, "player_season_stats", player_id=player_id)["games_played"] == 2


def test_empty_log_and_club_stats_alone_delete_nothing(tmp_path, run):
    player_id = players_of("T00")[5]
    store = SnapshotStore(tmp_path / "store")
    assert run(FakeNHL({FIRST}), store, on="2026-10-08") == 0
    before = tables(store)

    nhl = FakeNHL({FIRST})
    nhl.overrides[f"player/{player_id}/game-log/{SEASON}/2"] = lambda p: {"gameLog": []}
    nhl.overrides[f"club-stats/T00/{SEASON}/2"] = lambda p: {
        **p, "skaters": [s for s in p["skaters"] if s["playerId"] != player_id]
    }
    assert run(nhl, store) == 1

    for table in ("player_game_stats", "player_game_metrics"):
        assert tables(store)[table] == before[table]


def test_games_are_rechecked_for_three_days(tmp_path, run):
    store = SnapshotStore(tmp_path / "store")
    assert run(FakeNHL({FIRST}), store, on="2026-10-07") == 0
    # A correction that moves no season total still has to reach the stored game row.
    for day, shots, stored in (("2026-10-10", 9, 9), ("2026-10-11", 8, 9)):
        nhl = FakeNHL({FIRST})
        nhl.overrides[f"player/{HOME_SCORER}/game-log/{SEASON}/2"] = lambda p, shots=shots: {
            "gameLog": [{**p["gameLog"][0], "shots": shots, "plusMinus": shots}]
        }
        assert run(nhl, store, on=day) == 0
        kept = row(store, "player_game_stats", player_id=HOME_SCORER, game_id=FIRST)
        assert (kept["shots"], kept["plus_minus"]) == (stored, stored)
        assert (f"gamecenter/{FIRST}/play-by-play" in nhl.requests) is (day == "2026-10-10")


@pytest.mark.parametrize("first", [
    mock.Mock(status_code=429, headers={"Retry-After": "7"}),
    requests.exceptions.ChunkedEncodingError("cut off"),
    mock.Mock(status_code=200, json=mock.Mock(side_effect=requests.exceptions.JSONDecodeError("cut", "", 0))),
])
def test_temporary_failures_are_retried(monkeypatch, first):
    session = mock.Mock()
    session.get.side_effect = [first, mock.Mock(status_code=200, json=lambda: {"ok": 1})]
    monkeypatch.setattr(nhl_api, "_session", lambda: session)
    monkeypatch.setattr(nhl_api.time, "sleep", lambda seconds: None)
    monkeypatch.setattr(nhl_api, "_next_start", 0.0)
    monkeypatch.setattr(nhl_api, "_interval", 0.5)

    assert nhl_api._request("x") == {"ok": 1}
    assert session.get.call_count == 2


def test_supabase_reads_every_page_and_deletes_by_full_key():
    store = SupabaseStore.__new__(SupabaseStore)
    store.client = mock.MagicMock()
    query = store.client.table.return_value.select.return_value.order.return_value.order.return_value
    served = [{"id": n, "game_id": 1, "event_id": n} for n in range(2500)]
    query.range.side_effect = lambda low, high: mock.Mock(
        **{"execute.return_value.data": served[low:high + 1]}
    )

    rows = store.read("shots")
    assert len(rows) == 2500 and rows[-1] == {"game_id": 1, "event_id": 2499}

    store.upsert("shots", rows[:1])
    upsert = store.client.table.return_value.upsert
    assert upsert.call_args.kwargs == {"on_conflict": "game_id,event_id"}

    store.delete("shots", [{"game_id": 1, "event_id": 5}, {"game_id": 1, "event_id": 6}])
    delete = store.client.table.return_value.delete.return_value
    delete.eq.assert_called_once_with("game_id", 1)
    delete.eq.return_value.in_.assert_called_once_with("event_id", [5, 6])


def test_supabase_requests_are_retried_only_for_temporary_failures(monkeypatch):
    monkeypatch.setattr("store.time.sleep", lambda seconds: None)
    store = SupabaseStore.__new__(SupabaseStore)
    query = mock.Mock()
    query.execute.side_effect = [
        httpx.ConnectError("reset"), APIError({"code": 502}), APIError({"code": "PGRST001"}), "done",
    ]
    assert store._execute(query) == "done"

    for code in ("42501", 404):  # permission denied, and a 404 from a gateway
        query.execute.side_effect = [APIError({"code": code}), "done"]
        with pytest.raises(APIError):
            store._execute(query)


def test_past_season_load_does_not_become_current():
    assert transforms.season_row(20252026, 20262027) == {
        "season_id": 20252026, "season_label": "2025-2026", "is_current": False,
    }
    with mock.patch.object(pipeline, "run_season", return_value=[]) as job, mock.patch.object(
        pipeline, "SupabaseStore"
    ):
        pipeline.main(["--season", "20252026"])
    assert job.call_args.args[1] == 20252026
    assert job.call_args.args[2] != 20252026


def test_anon_key_is_refused_before_any_work():
    # A JWT whose payload is {"role": "anon"}.
    with pytest.raises(SystemExit, match="anon key"):
        SupabaseStore("http://localhost", "header.eyJyb2xlIjogImFub24ifQ.signature")
