"""Endpoint contracts against a tiny hand-made snapshot; nothing leaves the process."""
import json
from datetime import date, datetime, timezone
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from . import cache, store
from .main import app
from .routers import today
from .routers.profile import insight

SEASON = 20262027
client = TestClient(app)


def _game(game_id, day, home_score, away_score, home_xg=None, away_xg=None, last="REG"):
    final = home_score is not None
    return {
        "game_id": game_id, "season_id": SEASON, "game_date": day, "start_time_utc": f"{day}T23:00:00Z",
        "state": "OFF" if final else "FUT", "home_abbrev": "EDM", "away_abbrev": "CGY",
        "home_score": home_score, "away_score": away_score, "last_period_type": last if final else None,
        "home_stats": {"xg": home_xg} if final else None, "away_stats": {"xg": away_xg} if final else None,
    }


def _player_game(game_id, day, player_id, goals, assists, xg):
    return {
        "player_id": player_id, "game_id": game_id, "season_id": SEASON, "game_date": day,
        "team_abbrev": "EDM", "opponent_abbrev": "CGY", "home": True, "role": "skater",
        "goals": goals, "assists": assists, "points": goals + assists, "xg": xg, "gsax": None,
    }


DAYS = [f"2026-12-{d:02d}" for d in range(1, 17, 2)]  # eight game days, last is Dec 15

TABLES = {
    "players": [
        {"player_id": 1, "first_name": "Hot", "last_name": "Hand", "position": "C", "headshot": "h.png",
         "birth_date": "1997-01-13", "career": {
             "totals": {"games_played": 500, "goals": 200, "assists": 300, "points": 500},
             "seasons": [{"season_id": 20152016, "team": "CGY", "games_played": 82, "points": 61}]}},
        {"player_id": 2, "first_name": "Due", "last_name": "Soon", "position": "D", "headshot": None},
    ],
    "player_season_stats": [
        {"player_id": 1, "season_id": 20252026, "team_abbrev": "CGY", "games_played": 10, "goals": 1,
         "assists": 1, "points": 2},
        {"player_id": 1, "season_id": SEASON, "team_abbrev": "CGY,EDM", "games_played": 20, "goals": 12,
         "assists": 12, "points": 24, "plus_minus": 3, "shots": 60},
        {"player_id": 2, "season_id": SEASON, "team_abbrev": "EDM", "games_played": 20, "goals": 1,
         "assists": 3, "points": 4},
    ],
    "goalie_season_stats": [],
    "test_database": [
        {"Player ID": 1, "first_name": "Hot", "Last Name": "Hand", "Headshot": "h.png", "Games Played": 450,
         "Goals": 180, "Assists": 270, "Points": 450, "Position": "C", "Team Abbreviation": "EDM"},
        {"Player ID": 2, "first_name": "Due", "Last Name": "Soon", "Headshot": None, "Games Played": 90,
         "Goals": 5, "Assists": 20, "Points": 25, "Position": "D", "Team Abbreviation": "EDM"},
    ],
    "player_game_stats": [],
    "team_stats": [
        {"team_id": 22, "season_id": SEASON, "team_full_name": "Edmonton Oilers", "wins": 5, "losses": 2,
         "ot_losses": 1, "points": 11, "goals_for": 30},
    ],
    "games": [_game(100 + i, day, 3, 2, 3.0, 1.0) for i, day in enumerate(DAYS)] + [_game(200, "2026-12-30", None, None)],
    "player_game_metrics": [
        row
        for i, day in enumerate(DAYS)
        for row in (_player_game(100 + i, day, 1, 1, 1, 0.4), _player_game(100 + i, day, 2, 0, 0, 0.5))
    ],
    "player_metrics": [
        {"player_id": 1, "season_id": SEASON, "team_abbrev": "EDM", "position_group": "F", "games_played": 20,
         "toi_seconds": 24000, "qualified": True, "values": {"points_60": 3.6, "gax": 5.4},
         "percentiles": {"points_60": 97, "gax": 99}},
        {"player_id": 2, "season_id": SEASON, "team_abbrev": "EDM", "position_group": "D", "games_played": 20,
         "toi_seconds": 26000, "qualified": False, "values": {"points_60": 0.5}, "percentiles": {}},
    ],
    "shots": [
        {"game_id": 100, "event_id": 1, "season_id": SEASON, "game_date": DAYS[0], "team_abbrev": "EDM",
         "opponent_abbrev": "CGY", "shooter_id": 1, "goalie_id": 9, "period": 2, "x": 80, "y": 3,
         "shot_type": "wrist", "result": "goal", "strength": "ev", "xg": 0.2, "rebound": False, "rush": True,
         "empty_net": False},
        # No stat rows for this game yet.
        {"game_id": 199, "event_id": 1, "season_id": SEASON, "game_date": "2026-12-21", "shooter_id": 1},
    ],
    "team_metrics": [
        {"team_abbrev": "EDM", "season_id": SEASON, "games_played": 8, "values": {"xgf_pct": 0.6, "gax": 2.0},
         "ranks": {"xgf_pct": 3}},
        {"team_abbrev": "CGY", "season_id": SEASON, "games_played": 8, "values": {"xgf_pct": 0.4}, "ranks": {}},
    ],
    "model_meta": [
        {"key": "xg_card", "data": {"version": "1", "auc": 0.77}},
        {"key": f"league_shot_density:{SEASON}:F", "data": {"cell_ft": 5, "skater_hours": 10, "cells": [[80, 0, 4]]}},
    ],
}


@pytest.fixture(autouse=True)
def snapshot(tmp_path, monkeypatch):
    for name, rows in TABLES.items():
        (tmp_path / f"{name}.json").write_text(json.dumps(rows))
    monkeypatch.setenv("ANALYTICS_SNAPSHOT_DIR", str(tmp_path))
    cache._timed_cache.clear()
    cache.set_cache([])
    yield tmp_path


def _schedule(games):
    body = {"gameWeek": [{"date": "2026-12-22", "games": games}]}
    return httpx.Response(200, json=body, request=httpx.Request("GET", "https://example.test"))


def test_analytics_endpoints_return_contract_keys(snapshot):
    profile = client.get("/players/1/profile").json()
    assert set(profile) == {"player", "season_id", "seasons", "is_goalie", "games_played", "toi_seconds",
                            "qualified", "group_size", "totals", "metrics", "insight", "games", "career"}
    assert profile["player"]["name"] == "Hot Hand"
    assert profile["player"]["birth_date"] == "1997-01-13"
    assert profile["insight"] == "Scoring 5 more goals than the chances suggest."
    assert profile["metrics"][0] == {"id": "points_60", "value": 3.6, "percentile": 97, "group_avg": 3.6}
    assert profile["group_size"] == 1 and len(profile["games"]) == 8 and profile["career"]["totals"]["points"] == 500
    second = client.get("/players/2/profile").json()
    assert second["insight"] is None and second["career"] is None

    # A finished season is described in the past tense.
    rows = TABLES["player_metrics"]
    (snapshot / "player_metrics.json").write_text(json.dumps(rows + [{**rows[0], "season_id": 20252026}]))
    cache._timed_cache.clear()
    past = client.get("/players/1/profile?season=20252026").json()
    assert past["insight"] == "Scored 5 more goals than the chances suggested."
    assert insight("G", True, {"gsax": -9.0}, {}, past=True) == (
        "Allowed 9 more goals than a typical goalie would have on the same shots.")
    assert insight("D", True, {"points_60": 2.4}, {"points_60": 97}, past=True) == (
        "Posted 2.40 points per 60 minutes, better than 97% of qualified defence.")

    shots = client.get("/players/1/shots").json()
    assert set(shots) == {"season_id", "role", "shots", "density", "player_hours"}
    assert shots["shots"] == [{"x": 80, "y": 3, "type": "wrist", "result": "goal", "strength": "ev", "xg": 0.2,
                               "date": "2026-12-01", "opponent": "CGY", "rebound": False, "rush": True,
                               "period": 2, "empty_net": False}]
    assert shots["player_hours"] == 6.67 and shots["density"]["cell_ft"] == 5

    leaders = client.get("/leaders?group=F&q=hand").json()
    assert set(leaders) == {"season_id", "group", "players"}
    assert set(leaders["players"][0]) == {"id", "name", "team", "position", "position_group", "headshot",
                                          "games_played", "toi_seconds", "qualified", "goals", "assists",
                                          "points", "values", "percentiles"}
    assert leaders["players"][0]["points"] == 24

    team = client.get("/teams/edm").json()
    assert set(team) == {"team", "season_id", "record", "metrics", "games", "drivers", "schedule"}
    assert team["record"] == {"wins": 5, "losses": 2, "ot_losses": 1, "points": 11}
    assert set(team["games"][0]) == {"game_id", "date", "opponent", "home", "gf", "ga", "gf_play", "ga_play",
                                       "xgf", "xga", "result"}
    assert team["drivers"][0]["gax"] == 4.8 and team["drivers"][0]["points"] == 16
    assert [g["game_id"] for g in team["schedule"]] in ([200], [])
    assert set(client.get("/teams/EDM?season=20252026").json()["record"].values()) == {None}
    assert set(client.get("/teams/EDM/shots").json()) == {"season_id", "for", "against"}

    standing = client.get("/standings").json()["standings"][0]
    assert standing["team_abbrev"] == "EDM" and standing["points"] == 11
    assert standing["metrics"] == {"xgf_pct": 0.6, "gax": 2.0, "gsax": None}
    assert standing["trend"][0] == {"date": "2026-12-09", "xgf_pct": 0.75}

    assert set(client.get("/metrics").json()) == {"skater", "goalie", "team"}
    assert client.get("/model").json() == {"version": "1", "auc": 0.77}
    for path in ("/players/99/profile", "/players/99/shots", "/teams/XXX", "/teams/XXX/shots"):
        assert client.get(path).status_code == 404, path


def test_today_falls_back_to_stored_games_when_nhl_fails_and_still_lists_movers():
    with patch.object(today, "eastern_today", return_value=date(2026, 12, 22)):
        with patch.object(today.httpx, "get", side_effect=httpx.ConnectTimeout("slow")):
            body = client.get("/today").json()
        assert body["live"] is False and body["games"] == [] and body["last_game_date"] == "2026-12-15"
        assert body["standouts"][0]["line"] == "1 goal and 1 assist"
        assert [m["name"] for m in body["hot"]] == ["Hot Hand"]
        assert body["hot"][0]["line"] == "10 points in the last 5 games, 1.2 per game this season"
        assert [m["line"] for m in body["due"]] == ["0 goals from 4.0 expected in the last 8 games"]

        cache._timed_cache.clear()
        game = {"id": 300, "gameType": 2, "gameState": "FUT", "startTimeUTC": "2026-12-23T02:00:00Z",
                "homeTeam": {"abbrev": "EDM"}, "awayTeam": {"abbrev": "CGY"}}
        with patch.object(today.httpx, "get", return_value=_schedule([game])):
            body = client.get("/today").json()
    assert body["live"] is True
    assert body["games"][0]["home"] == {
        "abbrev": "EDM", "name": "Edmonton Oilers", "score": None,
        "record": {"wins": 5, "losses": 2, "ot_losses": 1, "points": 11},
        "xgf_pct": 0.6, "last10_xgf_pct": 0.75, "last5": ["W"] * 5,
    }
    # Opening night: the new season has a schedule but no stats or standings yet.
    opener = {**game, "season": 20272028}
    cache._timed_cache.clear()
    with patch.object(today, "eastern_today", return_value=date(2026, 12, 22)):
        with patch.object(today.httpx, "get", return_value=_schedule([opener])):
            body = client.get("/today").json()
    home = body["games"][0]["home"]
    assert home["record"] == {"wins": 0, "losses": 0, "ot_losses": 0, "points": 0} and home["last5"] == []
    assert body["last_game_date"] == "2026-12-15" and body["hot"]
    # 03:00 UTC is still the previous evening in the NHL's time zone.
    assert today.eastern_today(datetime(2026, 12, 23, 3, tzinfo=timezone.utc)) == date(2026, 12, 22)


def test_old_endpoints_keep_their_shapes_without_the_analytics_tables(snapshot):
    for name in ("games", "shots", "player_game_metrics", "player_metrics", "team_metrics", "model_meta"):
        (snapshot / f"{name}.json").unlink()
    with TestClient(app) as started:  # runs startup
        assert started.get("/health").json()["players_cached"] == 2
        career = started.get("/players?stats_scope=career").json()
        assert set(career) == {"data", "page", "limit", "total"}
        assert career["data"][0] == {
            "id": 1, "Player ID": 1, "firstName": "Hot", "lastName": "Hand", "headshot": "h.png",
            "position": "C", "teamAbbr": "EDM", "gamesPlayed": 500, "goals": 200, "assists": 300, "points": 500,
        }
        assert set(started.get("/players").json()["data"][0]) == set(career["data"][0]) | {"pointsPaceChange"}
        assert started.get("/players/1").json()["player"]["points"] == 500
        assert set(started.get("/players/1/detail").json()) == {
            "player", "season_type", "season", "previous_season", "career", "form_last_5",
            "home_away_splits", "recent_games"}
        assert started.get("/teams").json() == {"teams": ["EDM"]}
        radar = started.get("/player-radar-context").json()["players"]
        assert [(p["goals"], p["pp_points"]) for p in radar] == [(12, None), (1, None)]
        standing = started.get("/standings").json()["standings"][0]
        assert standing["trend"] == [] and standing["metrics"]["xgf_pct"] is None
        for path in ("/players/1/profile", "/players/1/shots", "/leaders", "/teams/EDM", "/teams/EDM/shots",
                     "/today", "/model"):
            reply = started.get(path)
            assert reply.status_code == 503, path
            assert "not available yet" in reply.json()["detail"]


def test_career_scope_uses_test_database_until_players_career_exists(snapshot):
    players = [{k: v for k, v in p.items() if k != "career"} for p in TABLES["players"]]
    (snapshot / "players.json").write_text(json.dumps(players))
    career = client.get("/players?stats_scope=career").json()["data"]
    assert [(p["id"], p["gamesPlayed"], p["points"], p["teamAbbr"]) for p in career] == [(1, 450, 450, "EDM"), (2, 90, 25, "EDM")]


def test_supabase_missing_table_is_reported_as_missing(monkeypatch):
    monkeypatch.delenv("ANALYTICS_SNAPSHOT_DIR")

    class Missing:
        def __getattr__(self, name):
            def call(*args, **kwargs):
                if name == "execute":
                    raise APIError({"code": "PGRST205", "message": "no such table"})
                return self
            return call

    monkeypatch.setattr(store, "_client", lambda: Missing())
    assert client.get("/model").status_code == 503


@pytest.mark.parametrize("failure", [
    APIError({"code": "57014", "message": "timeout"}),
    httpx.ReadTimeout("slow"),
    httpx.RemoteProtocolError("dropped"),
])
def test_standings_survive_unreadable_analytics_tables(monkeypatch, caplog, failure):
    """A grant or RLS mistake on the extras must not take down the base response."""
    monkeypatch.delenv("ANALYTICS_SNAPSHOT_DIR")

    class Query:
        def __init__(self, table):
            self.table_name = table

        def __getattr__(self, name):
            def call(*args, **kwargs):
                if name != "execute":
                    return self
                if self.table_name == "team_stats":
                    return type("Reply", (), {"data": TABLES["team_stats"]})()
                if self.table_name == "team_metrics":
                    raise APIError({"code": "42501", "message": "refused"})
                raise failure
            return call

    monkeypatch.setattr(store, "_client", lambda: type("C", (), {"table": lambda _, name: Query(name)})())
    reply = client.get("/standings")
    assert reply.status_code == 200
    assert reply.json()["standings"][0]["trend"] == []
    assert "table team_metrics unavailable: 42501" in caplog.text
    assert "standings without games" in caplog.text
    # A passing failure isn't held for the full ten minutes, here or downstream.
    assert reply.headers["cache-control"] == "public, max-age=60"
    assert cache.timed_get("standings") is None


def test_last_night_stays_up_while_a_game_is_still_live():
    live = {"id": 301, "gameType": 2, "gameState": "LIVE", "homeTeam": {"abbrev": "EDM", "score": 1},
            "awayTeam": {"abbrev": "CGY", "score": 0}}
    started, stuck = "2026-12-22T03:00:00Z", "2026-12-21T17:00:00Z"
    cases = (("LIVE", started, "2026-12-21", [301]), ("OFF", started, "2026-12-22", [302]),
             # Left marked live for half a day, or with no start time to judge by.
             ("LIVE", stuck, "2026-12-22", [302]), ("LIVE", None, "2026-12-22", [302]))
    for state, start, shown, ids in cases:
        cache._timed_cache.clear()
        week = {"gameWeek": [{"date": "2026-12-21", "games": [{**live, "gameState": state, "startTimeUTC": start}]},
                             {"date": "2026-12-22", "games": [{**live, "id": 302, "gameState": "FUT"}]}]}
        reply = httpx.Response(200, json=week, request=httpx.Request("GET", "https://example.test"))
        # 1am Eastern on the 22nd.
        now = datetime(2026, 12, 22, 6, tzinfo=timezone.utc)
        with patch.object(today, "utc_now", return_value=now):
            with patch.object(today.httpx, "get", return_value=reply) as get:
                body = client.get("/today").json()
        assert (body["date"], [g["game_id"] for g in body["games"]]) == (shown, ids)
        assert body["last_game_date"] == "2026-12-15"
        assert get.call_count == 1 and get.call_args[0][0].endswith("/2026-12-21")


def test_team_and_goalie_views_from_the_right_side_of_each_game(snapshot):
    def game(n, home, away, home_score, away_score, last="REG", edm_xg=3.0, other_xg=1.0):
        edm_home = home == "EDM"
        return {**_game(400 + n, f"2026-11-{n:02d}", home_score, away_score, last=last),
                "home_abbrev": home, "away_abbrev": away,
                "home_stats": {"xg": edm_xg if edm_home else other_xg},
                "away_stats": {"xg": other_xg if edm_home else edm_xg}}

    # Twelve games; the first two are lopsided so a ten game window has to drop them.
    games = [game(n, "EDM", "CGY", 3, 2, edm_xg=0.0, other_xg=4.0) for n in (1, 2)]
    games += [game(n, "EDM", "CGY", 3, 2) for n in range(3, 8)]
    games += [game(8, "CGY", "EDM", 5, 1), game(9, "EDM", "CGY", 1, 2, "OT"), game(10, "CGY", "EDM", 2, 3, "SO"),
              game(11, "EDM", "CGY", 0, 4), game(12, "CGY", "EDM", 4, 3, "SO")]
    (snapshot / "games.json").write_text(json.dumps(games))
    (snapshot / "players.json").write_text(json.dumps(
        TABLES["players"] + [{"player_id": 9, "first_name": "Net", "last_name": "Minder", "position": "G"}]))
    (snapshot / "player_game_metrics.json").write_text(json.dumps(
        TABLES["player_game_metrics"] + [{**_player_game(100, DAYS[0], 9, 0, 0, None), "role": "goalie"}]))
    (snapshot / "shots.json").write_text(json.dumps(
        [{**TABLES["shots"][0], "team_abbrev": "CGY", "opponent_abbrev": "EDM", "shooter_id": 5, "goalie_id": 9}]))

    team = client.get("/teams/EDM").json()
    last = {g["game_id"]: g for g in team["games"]}
    assert [g["result"] for g in team["games"][-5:]] == ["L", "OTL", "W", "L", "OTL"]
    assert {k: last[408][k] for k in ("home", "gf", "ga", "xgf", "xga", "result")} == {
        "home": False, "gf": 1, "ga": 5, "xgf": 3.0, "xga": 1.0, "result": "L"}
    # Official scores keep the shootout goal; the per-game goals for form don't.
    assert [(last[i]["gf"], last[i]["ga"], last[i]["gf_play"], last[i]["ga_play"]) for i in (410, 412)] == [
        (3, 2, 2, 2), (3, 4, 3, 3)]
    assert client.get("/standings").json()["standings"][0]["trend"][-1] == {"date": "2026-11-12", "xgf_pct": 0.75}
    with patch.object(today, "eastern_today", return_value=date(2026, 12, 22)):
        with patch.object(today.httpx, "get", return_value=_schedule([
                {"id": 1, "gameType": 2, "gameState": "FUT", "homeTeam": {"abbrev": "EDM"},
                 "awayTeam": {"abbrev": "CGY"}}])):
            home = client.get("/today").json()["games"][0]["home"]
    assert home["last5"] == ["L", "OTL", "W", "L", "OTL"] and home["last10_xgf_pct"] == 0.75

    shots = client.get("/players/9/shots").json()
    assert shots["role"] == "goalie" and [s["opponent"] for s in shots["shots"]] == ["CGY"]


def test_supabase_reads_filter_order_and_page(monkeypatch):
    monkeypatch.delenv("ANALYTICS_SNAPSHOT_DIR")
    queries = []

    class Query:
        def __init__(self, table):
            self.calls = [("table", table)]
            queries.append(self.calls)

        def __getattr__(self, name):
            def call(*args, **kwargs):
                if name == "execute":
                    start = self.calls[-1][1]
                    rows = [{"event_id": i} for i in range(1005)][start:start + 1000]
                    return type("Reply", (), {"data": rows})()
                self.calls.append((name, *args, *kwargs.values()))
                return self
            return call

    monkeypatch.setattr(store, "_client", lambda: type("C", (), {"table": lambda _, name: Query(name)})())
    found = store.rows("shots", eq={"shooter_id": 1, "season_id": SEASON}, gte={"period": 2},
                       order=(("game_date", True),))
    assert len(found) == 1005
    expected = [("table", "shots"), ("select", "*"), ("eq", "shooter_id", 1), ("eq", "season_id", SEASON),
                ("gte", "period", 2), ("order", "game_date", True), ("order", "game_id"), ("order", "event_id")]
    assert queries == [expected + [("range", 0, 999)], expected + [("range", 1000, 1999)]]

    queries.clear()
    cache._timed_cache.clear()
    for _ in range(2):
        assert client.get(f"/teams/EDM/shots?season={SEASON}").status_code == 200
    # Both directions, two pages each, then served from the cache.
    assert len(queries) == 4
