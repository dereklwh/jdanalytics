"""Daily ETL: NHL API -> existing tables, shots, xG and season metrics.

python pipeline.py              current season, only what's new (the daily job)
python pipeline.py --backfill   last season and this one from scratch (first load, hours)
python pipeline.py --snapshot   both seasons into data/raw/snapshot/*.json, no Supabase

Everything is fetched and checked before anything is written, and the games rows are written last,
so an interrupted or refused run is repaired by running it again.
"""
import argparse
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

from dotenv import load_dotenv

import checks
import transforms
from analytics import games as game_tables
from analytics import metrics, shots as shot_parser, xg
from scrapers.nhl_api import forget, text
from scrapers.nhl_api import stats as api_stats
from scrapers.scrape_edge import scrape_skater_edge
from scrapers.scrape_game_logs import scrape_game_logs
from scrapers.scrape_games import is_finished, scrape_play_by_play, scrape_schedule, scrape_team_game_stats
from scrapers.scrape_players import scrape_profiles, scrape_roster_ids
from scrapers.scrape_teams import scrape_club_stats, scrape_standings
from scrapers.season_config import DEFAULT_SEASON_ID
from store import SnapshotStore, Staged, SupabaseStore, changed

SNAPSHOT_DIR = Path(__file__).parent / "raw" / "snapshot"
RECHECK_DAYS = 3  # recent games are refetched so late scoring corrections land
EARLY_SEASON_GAMES = 5  # EDGE can be empty for the first days of a season
EDGE_METRICS = ("max_speed", "bursts_60", "top_shot_speed", "distance_60", "oz_time", "dz_time", "oz_starts")


def previous_season(season_id: int) -> int:
    start = season_id // 10000 - 1
    return start * 10000 + start + 1


def require(rows, what):
    if not rows:
        raise RuntimeError(f"The NHL API returned no {what}; refusing to continue with partial data.")
    return rows


# ---------------------
# Games and shots
# ---------------------

def fetch_games(todo, season_id):
    """{game_id: (games row, shots, play-by-play)} for the games that arrived whole, and faults for the rest."""
    pbps = scrape_play_by_play([g["id"] for g in todo])
    rails = scrape_team_game_stats(todo)
    whole, faults = {}, {}
    for game in todo:
        game_id = game["id"]
        try:
            row = game_tables.game_row(game, season_id, rails[game_id])
            found = shot_parser.parse_shots(pbps[game_id])
            dressed = len(pbps[game_id]["rosterSpots"])
            fault = checks.game_fault(row, found)
            if dressed < checks.MIN_DRESSED:
                fault = fault or f"only {dressed} players on the roster"
        except (AttributeError, KeyError, TypeError, ValueError) as error:
            fault = f"unreadable response ({type(error).__name__}: {error})"
        if fault:
            faults[game_id] = fault
            forget(f"gamecenter/{game_id}/*")
        else:
            whole[game_id] = row, found, pbps[game_id]
    return whole, faults


def load_games(store, season_id, schedule, coefficients, problems):
    """Fetch what's new. Returns (games rows, the stored ones they may be compared with, shots,
    play-by-play, ids not loaded before, ids with no shots at all)."""
    stored = {g["game_id"]: g for g in store.read("games", season_id)}
    # A games row only gets stats once the whole run has been written.
    done = {game_id for game_id, g in stored.items() if g["home_stats"] is not None}
    old_shots = store.read("shots", season_id)
    by_game = defaultdict(list)
    for shot in old_shots:
        by_game[shot["game_id"]].append(shot)

    finished = [g for g in schedule if is_finished(g)]
    reverted = done - {g["id"] for g in finished}
    if reverted:
        problems.append(f"the schedule no longer shows {len(reverted)} loaded games as finished; kept them")
        forget("schedule/*")
    new = {g["id"] for g in finished if g["id"] not in done or stored[g["id"]]["state"] != "OFF"}
    broken = {game_id for game_id in done if checks.game_fault(stored[game_id], by_game[game_id])}
    recent = (date.today() - timedelta(days=RECHECK_DAYS)).isoformat()
    todo = [g for g in finished if g["id"] in new | broken or g["gameDate"] >= recent]
    print(f"Games: {len(schedule)} scheduled, {len(finished)} finished, {len(todo)} to fetch")
    whole, faults = fetch_games(todo, season_id)
    problems.extend(f"game {game_id}: {fault}; left as it was" for game_id, fault in faults.items())

    new_shots = [shot for _, found, _ in whole.values() for shot in found]
    rescored = [{**shot, "xg": xg.score(shot, coefficients)} for shot in old_shots if shot["game_id"] not in whole]
    for shot in new_shots:
        shot["xg"] = xg.score(shot, coefficients)

    games = []
    for game in schedule:
        game_id, kept = game["id"], stored.get(game["id"])
        if game_id in whole:
            row = whole[game_id][0]
        elif game_id in reverted:
            row = dict(kept)
        elif is_finished(game) and kept:
            row = {**kept, "state": game["gameState"]}
        else:
            row = game_tables.game_row(game, season_id, None)
        games.append(row)
    # A fixed order keeps summed xG identical between a full load and an incremental one.
    shots = sorted(rescored + new_shots, key=lambda shot: (shot["game_id"], shot["event_id"]))
    game_tables.add_shot_totals(games, shots)

    keys = {(shot["game_id"], shot["event_id"]) for shot in new_shots}
    stale = [s for s in old_shots if s["game_id"] in whole and (s["game_id"], s["event_id"]) not in keys]
    changes = changed("shots", new_shots, old_shots)
    # Take the "done" mark off a game before its shots change, so a crash part-way gets it refetched.
    unmarked = done & {shot["game_id"] for shot in changes + stale}
    store.upsert("games", [{**stored[game_id], "home_stats": None, "away_stats": None} for game_id in unmarked])
    store.upsert("shots", changes + changed("shots", rescored, old_shots))
    store.delete("shots", stale)

    known = [row for game_id, row in stored.items() if game_id not in unmarked]
    pbps = {game_id: pbp for game_id, (_, _, pbp) in whole.items()}
    unloaded = set(faults) - set(by_game)
    return games, known, shots, pbps, new & set(whole), unloaded


# ---------------------
# Players
# ---------------------

def club_games(clubs) -> Counter:
    """{player_id: games played this season, over every team}."""
    played = Counter()
    for club in clubs.values():
        for group in ("skaters", "goalies"):
            for player in club[group]:
                played[player["playerId"]] += player["gamesPlayed"]
    return played


def load_players(store, season_id, teams, clubs, new_pbps, current, problems):
    """Upsert bios and careers for anyone who lacks an up-to-date one or just played; returns
    {player_id: players row}."""
    rows = store.read("players")
    stored = {p["player_id"]: p for p in rows if p["player_id"] is not None}
    if len(rows) > len(stored):
        print(f"Warning: skipping {len(rows) - len(stored)} players rows with no player_id")
    listed = {p["playerId"]: p for club in clubs.values() for group in ("skaters", "goalies") for p in club[group]}
    played = club_games(clubs)

    def covers(pid, career):
        return checks.career_current(career, season_id, played[pid])

    roster = scrape_roster_ids(teams) if current else []
    known = set(listed) | set(roster) | set(stored)
    wanted = {pid for pid in known if not covers(pid, stored.get(pid, {}).get("career"))}
    if current:  # career totals move with every game
        wanted |= {spot["playerId"] for pbp in new_pbps for spot in pbp["rosterSpots"]}
    profiles = {p["playerId"]: p for p in scrape_profiles(sorted(wanted))}
    if current:  # a cached page from before a player's latest game
        behind = [pid for pid, p in profiles.items() if not covers(pid, transforms.career(p))]
        profiles.update({p["playerId"]: p for p in scrape_profiles(behind, fresh=0)})
    # Club stats carry this season's headshot, which the landing page can lag after a trade.
    headshots = {pid: p["headshot"] for pid, p in listed.items() if current and p.get("headshot")}

    fetched = []
    for pid, profile in profiles.items():
        old = stored.get(pid, {})
        # A field the page dropped keeps its stored value.
        row = {k: old.get(k) if v is None else v for k, v in transforms.player_row(profile).items()}
        row["headshot"] = headshots.get(pid, row["headshot"])
        if checks.career_shrank(row["career"], old.get("career"), season_id, played[pid]):
            problems.append(f"player {pid}: the NHL career page lost history; kept the stored career")
            forget(f"player/{pid}/landing")
            row["career"] = old["career"]
        fetched.append(row)
    moved = [
        {**stored[pid], "headshot": url}
        for pid, url in headshots.items() if pid in stored and pid not in profiles and stored[pid]["headshot"] != url
    ]
    for batch in (fetched, moved):  # one upsert per column set
        store.upsert("players", batch)

    players = {**stored, **{row["player_id"]: row for row in fetched + moved}}
    for pid in listed:
        if played[pid] and not covers(pid, players.get(pid, {}).get("career")):
            problems.append(f"player {pid}: the NHL career page is missing totals or games")
            forget(f"player/{pid}/landing")
    return players


def stints_by_player(clubs, group, game_rows) -> dict:
    """{player_id: [(team, club-stats row)]}, oldest team first."""
    first_game = {}
    for row in game_rows:
        key = row["player_id"], row["team_abbrev"]
        first_game[key] = min(row["game_date"], first_game.get(key, "9999"))
    stints = defaultdict(list)
    for team, club in clubs.items():
        for player in club[group]:
            stints[player["playerId"]].append((team, player))
    for player_id, entries in stints.items():
        entries.sort(key=lambda entry: first_game.get((player_id, entry[0]), "9999"))
    return stints


def log_totals(rows) -> dict:
    """{player_id: [games, goals, assists]} from game rows or game logs."""
    totals = defaultdict(lambda: [0, 0, 0])
    for player_id, row in rows:
        mine = totals[player_id]
        mine[0] += 1
        mine[1] += row.get("goals") or 0
        mine[2] += row.get("assists") or 0
    return totals


def load_game_logs(store, season_id, clubs, pbps, finished, current, problems):
    """Refetch logs for anyone who dressed in a fetched game (new or being rechecked, as corrections don't
    always move the totals) or whose stored rows don't add up to the NHL's totals.

    Returns (skater game rows, goalie game rows, {player_id: log} refetched, roles, removed (player, game) pairs).
    """
    tables = {"skater": "player_game_stats", "goalie": "goalie_game_stats"}
    stored = {role: store.read(table, season_id) for role, table in tables.items()}
    stored_metrics = store.read("player_game_metrics", season_id)

    expected, roles = defaultdict(lambda: [0, 0, 0]), {}
    for club in clubs.values():
        for group, role in (("skaters", "skater"), ("goalies", "goalie")):
            for player in club[group]:
                totals = expected[player["playerId"]]
                for index, key in enumerate(("gamesPlayed", "goals", "assists")):
                    totals[index] += player[key]
                roles[player["playerId"]] = role
    listed = set(expected)
    dressed = set()
    for pbp in pbps:
        for spot in pbp["rosterSpots"]:
            dressed.add(spot["playerId"])
            roles.setdefault(spot["playerId"], "goalie" if spot["positionCode"] == "G" else "skater")
    for role, rows in stored.items():
        for row in rows:
            roles.setdefault(row["player_id"], role)
    for row in stored_metrics:
        roles.setdefault(row["player_id"], row["role"])

    def differs(pid, totals):
        width = 1 if roles[pid] == "goalie" else 3  # goalie game rows don't store goals and assists
        return totals[pid][:width] != expected.get(pid, [0, 0, 0])[:width]

    # Both tables are checked: a run can stop between writing one and the other.
    have = [
        log_totals((row["player_id"], row) for rows in stored.values() for row in rows),
        log_totals((row["player_id"], row) for row in stored_metrics),
    ]
    behind = {pid for pid in listed | set(have[0]) | set(have[1]) if any(differs(pid, totals) for totals in have)}

    def fetch(player_ids, **cache):
        logs = scrape_game_logs(player_ids, season_id, final=not current, **cache)
        # One cutoff for the whole run: games that finish while it runs wait for the next one.
        return {pid: [g for g in log if g["gameId"] in finished] for pid, log in logs.items()}

    def totals_of(logs):
        return log_totals((pid, game) for pid, log in logs.items() for game in log)

    rosters = {}

    def off_the_rosters(pid, game_ids):
        unread = sorted(game_ids - set(rosters))
        forget(*(f"gamecenter/{game_id}/play-by-play" for game_id in unread))
        for game_id, pbp in scrape_play_by_play(unread).items():
            rosters[game_id] = {spot["playerId"] for spot in pbp["rosterSpots"]}
        return all(len(rosters[g]) >= checks.MIN_DRESSED and pid not in rosters[g] for g in game_ids)

    logs = fetch(sorted(dressed | behind))
    if current:  # cached logs from before a player's latest game
        totals = totals_of(logs)
        logs.update(fetch([pid for pid in logs if pid in listed and differs(pid, totals)], fresh=0))
    # A finished season's cache never expires, so an empty log for someone who played can't be kept.
    forget(*(f"player/{pid}/game-log/{season_id}/2" for pid, log in logs.items() if not log and pid in listed))

    stored_ids = defaultdict(set)
    for rows in (*stored.values(), stored_metrics):
        for row in rows:
            stored_ids[row["player_id"]].add(row["game_id"])
    totals, removed = totals_of(logs), set()
    for pid, log in logs.items():
        lost = stored_ids[pid] - {game["gameId"] for game in log}
        # Deleting takes a complete log and the games' rosters: day-old club stats and logs agree too.
        if lost and not differs(pid, totals) and off_the_rosters(pid, lost):
            removed |= {(pid, game_id) for game_id in lost}
        elif lost or (log and pid not in listed):
            what = f"game log is missing {len(lost)} stored games" if lost else "no club stats list this player"
            problems.append(f"player {pid}: {what}; kept what was stored")
            forget(f"player/{pid}/game-log/{season_id}/2")

    merged = {}
    for role, table in tables.items():
        build = transforms.goalie_game_row if role == "goalie" else transforms.skater_game_row
        fresh = [build(pid, game) for pid, log in logs.items() if roles[pid] == role for game in log]
        replaced = {(row["player_id"], row["game_id"]) for row in fresh}
        gone = [row for row in stored[role] if (row["player_id"], row["game_id"]) in removed]
        store.upsert(table, changed(table, fresh, stored[role]))
        store.delete(table, gone)
        dropped = replaced | removed
        merged[role] = fresh + [r for r in stored[role] if (r["player_id"], r["game_id"]) not in dropped]
    return merged["skater"], merged["goalie"], logs, roles, removed


def load_game_metrics(store, season_id, logs, roles, removed, shots, pbps, unloaded) -> list[dict]:
    stored = store.read("player_game_metrics", season_id)
    before = {(r["player_id"], r["game_id"]): r for r in stored}
    fresh = [
        game_tables.log_row(pid, season_id, roles[pid], game) for pid, log in logs.items() for game in log
        if game["gameId"] not in unloaded  # no shots, so its xG would be a made-up zero
    ]
    replaced = {(row["player_id"], row["game_id"]) for row in fresh}
    dropped = replaced | removed
    rows = [dict(r) for key, r in before.items() if key not in dropped] + fresh
    for row in rows:
        old = before.get((row["player_id"], row["game_id"]), {})
        row["faceoff_wins"], row["faceoffs"] = old.get("faceoff_wins"), old.get("faceoffs")
    # A log that turns up late needs its game's faceoffs counted again.
    uncounted = {r["game_id"] for r in rows if r["faceoffs"] is None} - set(pbps)
    faceoffs = {
        game_id: shot_parser.face_offs(pbp)
        for game_id, pbp in {**pbps, **scrape_play_by_play(sorted(uncounted))}.items()
    }
    for row in rows:
        if row["game_id"] in faceoffs:
            row["faceoff_wins"], row["faceoffs"] = faceoffs[row["game_id"]].get(row["player_id"], (0, 0))
    game_tables.add_shot_metrics(rows, shots)
    store.upsert("player_game_metrics", changed("player_game_metrics", rows, stored))
    return rows, {player_id for player_id, game_id in replaced - set(before)}


def load_season_stats(store, season_id, clubs, skater_games, goalie_games, game_metrics, removed, players,
                      problems):
    """The player_season_stats and goalie_season_stats tables; returns them keyed by player id."""
    games_of = defaultdict(list)
    for row in skater_games:
        games_of[row["player_id"]].append(row)
    faceoffs = defaultdict(lambda: [0, 0])
    for row in game_metrics:
        faceoffs[row["player_id"]][0] += row["faceoff_wins"] or 0
        faceoffs[row["player_id"]][1] += row["faceoffs"] or 0
    shoots = {pid: player["shoots_catches"] for pid, player in players.items()}

    skaters = [
        transforms.skater_season_row(pid, season_id, stints, games_of[pid], faceoffs[pid], shoots.get(pid))
        for pid, stints in stints_by_player(clubs, "skaters", skater_games).items()
    ]
    goalies = [
        transforms.goalie_season_row(pid, season_id, stints, shoots.get(pid))
        for pid, stints in stints_by_player(clubs, "goalies", goalie_games).items()
    ]
    logged = Counter(row["player_id"] for row in game_metrics)
    taken_out = {player_id for player_id, _ in removed}
    season_rows = {}
    for table, rows in (("player_season_stats", require(skaters, "skater stats")),
                        ("goalie_season_stats", require(goalies, "goalie stats"))):
        stored = {row["player_id"]: row for row in store.read(table, season_id)}
        accepted = []
        for row in rows:
            pid = row["player_id"]
            old = stored.get(pid, {})
            games, before = row["games_played"], old.get("games_played", 0)
            backwards = games < before and pid not in taken_out  # only a confirmed removal takes games away
            if backwards or games < logged[pid]:
                problems.append(f"player {pid}: club stats show fewer games than stored or logged")
                forget(f"club-stats/*/{season_id}/2")
                if before > games:
                    continue
            # A short log can't split the points. With no new game, the complete row is the better one.
            if games <= before and logged[pid] and old.get("pp_points") is not None and row.get("pp_points", 0) is None:
                continue
            accepted.append(row)
        store.upsert(table, accepted)
        season_rows.update(stored)
        season_rows.update({row["player_id"]: row for row in accepted})
    return season_rows


# ---------------------
# EDGE and season metrics
# ---------------------

def edge_values(detail, zone, toi_seconds) -> dict:
    """Flat edge metrics; anything EDGE doesn't report stays null."""
    detail, zone = detail or {}, zone or {}
    speed = detail.get("skatingSpeed", {})
    bursts = speed.get("burstsOver20", {}).get("value")
    distance = detail.get("totalDistanceSkated", {}).get("imperial")
    all_situations = next((z for z in zone.get("zoneTimeDetails", []) if z["strengthCode"] == "all"), {})
    per_60 = lambda amount: None if amount is None or not toi_seconds else round(amount / toi_seconds * 3600, 3)  # noqa: E731
    return dict(zip(EDGE_METRICS, (
        speed.get("speedMax", {}).get("imperial"),
        per_60(bursts),
        detail.get("topShotSpeed", {}).get("imperial") or None,
        per_60(distance),
        all_situations.get("offensiveZonePctg"),
        all_situations.get("defensiveZonePctg"),
        zone.get("zoneStarts", {}).get("offensiveZoneStartsPctg"),
    )))


def load_edge(store, season_id, game_metrics, gained, short, new_pbps, current, early, problems) -> dict:
    """{player_id: edge metrics}, refetching only skaters who played or have none yet. `short` players
    are missing game logs, so their ice time can't turn EDGE totals into rates."""
    stored = {row["player_id"]: row["data"] for row in store.read("player_edge", season_id)}
    toi = defaultdict(int)
    for row in game_metrics:
        if row["role"] == "skater":
            toi[row["player_id"]] += row["toi_seconds"]
    played = gained | {spot["playerId"] for pbp in new_pbps for spot in pbp["rosterSpots"]}

    def empty(data):
        return all(value is None for value in data.values())

    wanted = sorted(
        pid for pid in toi
        if pid not in short and (pid in played or empty(stored.get(pid, {})) or stored[pid].get("stale"))
    )
    fetched = scrape_skater_edge(wanted, season_id, final=not current)
    rows, blank = [], 0
    for pid, reports in fetched.items():
        data, old = edge_values(*reports, toi[pid]), stored.get(pid, {})
        if any(old.get(key) is not None and data[key] is None for key in EDGE_METRICS):
            problems.append(f"player {pid}: EDGE lost values; kept the stored ones")
            forget(f"edge/*/{pid}/{season_id}/2")
            data = {**old, "stale": True}  # refetched next run, played or not
        blank += empty(data)
        rows.append({"player_id": pid, "season_id": season_id, "data": data})
    # The odd player has no EDGE data at all; many at once means the endpoint is down.
    if blank > max(10, 0.05 * len(wanted)):
        message = f"EDGE returned nothing for {blank} of {len(wanted)} skaters"
        if early:
            print("Warning:", message)
        else:
            problems.append(message)
        forget(f"edge/*/*/{season_id}/2")
    store.upsert("player_edge", rows)
    return {**stored, **{row["player_id"]: row["data"] for row in rows}}


def load_metrics(store, season_id, games, shots, game_metrics, goalie_games, season_rows, players, edge, standings):
    started = {(r["player_id"], r["game_id"]): bool(r["games_started"]) for r in goalie_games}
    rows = [{**r, "started": started.get((r["player_id"], r["game_id"]), False)} for r in game_metrics]
    positions = {pid: player["position"] for pid, player in players.items()}
    player_rows = metrics.player_metrics(season_id, rows, shots, positions, season_rows, edge)
    store.upsert("player_metrics", player_rows)
    store.upsert("team_metrics", metrics.team_metrics(season_id, games, shots, standings))

    groups = {row["player_id"]: row["position_group"] for row in player_rows}
    toi = defaultdict(int)
    for row in player_rows:
        toi[row["position_group"]] += row["toi_seconds"]
    density = metrics.shot_density(shots, groups, toi)
    store.upsert("model_meta", [
        {"key": f"league_shot_density:{season_id}:{group}", "data": grid} for group, grid in density.items()
    ])


# ---------------------
# Orchestration
# ---------------------

def run_season(store, season_id, current_season_id) -> list[str]:
    """Bring one season up to date; returns what's missing or was refused."""
    current = season_id == current_season_id
    print(f"\n=== Season {season_id} ===")
    coefficients = xg.load_coefficients()
    schedule = require(scrape_schedule(season_id), f"schedule for {season_id}")
    stored_games = {g["game_id"]: g for g in store.read("games", season_id)}
    if current and not any(is_finished(game) for game in schedule):
        if not any(g["home_stats"] for g in stored_games.values()):
            print("No finished games yet; nothing to load.")  # September, before opening night
            return []
    standings = scrape_standings(season_id, None if current else schedule[-1]["gameDate"])
    teams = [text(row["teamAbbrev"]) for row in standings]
    clubs = scrape_club_stats(season_id, teams, final=not current)
    team_ids = {
        game[side]["abbrev"]: game[side]["id"] for game in schedule for side in ("homeTeam", "awayTeam")
    }
    faults = checks.source_faults(
        schedule, stored_games, standings, clubs, store.read("team_stats", season_id), team_ids
    )
    if faults:
        forget("schedule/*", "standings/*", f"club-stats/*/{season_id}/2")
        raise RuntimeError("Partial NHL responses, nothing written:\n  " + "\n  ".join(faults))
    require([p for club in clubs.values() for p in club["skaters"]], f"club stats for {season_id}")

    staged, problems = Staged(store), []
    scheduled = {game["id"] for game in schedule}
    dropped = [{"game_id": game_id} for game_id in stored_games if game_id not in scheduled]
    if dropped:  # never played, or source_faults would have refused the schedule
        print(f"Dropping {len(dropped)} unplayed games the schedule no longer lists")
    staged.delete("games", dropped)
    staged.upsert("seasons", [transforms.season_row(season_id, current_season_id)])
    if current:
        others = [s for s in store.read("seasons") if s["season_id"] != season_id and s["is_current"]]
        staged.upsert("seasons", [{**s, "is_current": False} for s in others])

    games, known_games, shots, pbps, new, unloaded = load_games(staged, season_id, schedule, coefficients, problems)
    new_pbps = [pbps[game_id] for game_id in sorted(new)]
    players = load_players(staged, season_id, teams, clubs, new_pbps, current, problems)
    finished = {g["id"] for g in schedule if is_finished(g)}
    finished |= {game_id for game_id, g in stored_games.items() if g["home_stats"] is not None}
    skater_games, goalie_games, logs, roles, removed = load_game_logs(
        staged, season_id, clubs, list(pbps.values()), finished, current, problems
    )
    game_metrics, gained = load_game_metrics(staged, season_id, logs, roles, removed, shots, pbps, unloaded)
    season_rows = load_season_stats(
        staged, season_id, clubs, skater_games, goalie_games, game_metrics, removed, players, problems
    )
    # After the season rows: a run that dies first still sees these, so it knows those rows may go down.
    staged.delete("player_game_metrics", [{"player_id": pid, "game_id": game_id} for pid, game_id in removed])

    team_rows = [
        transforms.team_stats_row(row, team_ids[text(row["teamAbbrev"])], games) for row in standings
    ]
    staged.upsert("team_stats", team_rows)

    early = max(row["gamesPlayed"] for row in standings) <= EARLY_SEASON_GAMES
    logged = Counter(row["player_id"] for row in game_metrics)
    short = {pid for pid, played in club_games(clubs).items() if logged[pid] < played}
    edge = load_edge(staged, season_id, game_metrics, gained, short, new_pbps, current, early, problems)
    records = [{**row, "team_abbrev": team} for row, team in zip(team_rows, teams)]
    load_metrics(
        staged, season_id, games, shots, game_metrics, goalie_games, season_rows, players, edge, records
    )
    staged.upsert("model_meta", [{"key": "xg_card", "data": xg.load_card()}])
    staged.upsert("games", changed("games", games, known_games))  # last: this marks the games as loaded
    staged.commit()
    return problems + checks.find_gaps(games, shots, game_metrics, clubs)


def run_pipeline(store, seasons, current_season_id=int(DEFAULT_SEASON_ID)):
    store.check()
    gaps = [gap for season_id in seasons for gap in run_season(store, season_id, current_season_id)]
    print(f"\nNHL API: {api_stats['requests']} requests, {api_stats['cache_hits']} cached, "
          f"throttled {api_stats['throttled']}x")
    if gaps:
        print(f"\n{len(gaps)} problems, the data is incomplete:", *gaps[:40], sep="\n  ")
        sys.exit(1)
    print("=== Pipeline complete ===")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--backfill", action="store_true", help="load last season as well as this one")
    parser.add_argument("--season", type=int, help="load one season, e.g. 20252026")
    parser.add_argument("--snapshot", nargs="?", const=SNAPSHOT_DIR, type=Path, help="write JSON files instead")
    args = parser.parse_args(argv)

    current = int(DEFAULT_SEASON_ID)
    if args.season:
        seasons = [args.season]
    elif args.backfill or args.snapshot:
        seasons = [previous_season(current), current]
    else:
        seasons = [current]

    if args.snapshot:
        store = SnapshotStore(args.snapshot)
    else:
        load_dotenv(Path(__file__).parent / ".env")
        store = SupabaseStore()
    run_pipeline(store, seasons, current)


if __name__ == "__main__":
    main()
