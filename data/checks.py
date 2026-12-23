"""What a response must pass before it may replace stored rows, and what a finished load must contain."""
from collections import Counter

import transforms
from scrapers.nhl_api import text
from scrapers.scrape_games import FINISHED, is_finished

TEAM_COUNT = 32
MIN_DRESSED = 30
SMALL_CORRECTION = 2  # games the NHL may take back from a past season without looking like a cut-off page
MAX_DROPPED = 5  # unplayed games a run may remove
MAX_UNSERVED = 3  # players in a season whose game log the NHL has never served


def source_faults(schedule, stored_games, standings, clubs, stored_teams, team_ids) -> list[str]:
    """Reasons the season-wide responses are partial. Any one stops the run before it writes."""
    faults = []
    scheduled = {game["id"] for game in schedule}
    missing = [g for game_id, g in stored_games.items() if game_id not in scheduled]
    lost = [g for g in missing if g["state"] in FINISHED]
    if lost:
        faults.append(f"the schedule is missing {len(lost)} finished games that are stored")
    if len(missing) - len(lost) > MAX_DROPPED:
        faults.append(f"the schedule is missing {len(missing) - len(lost)} unplayed games that are stored")
    if len(standings) != TEAM_COUNT:
        faults.append(f"standings list {len(standings)} teams, not {TEAM_COUNT}")

    finished = Counter(
        game[side]["abbrev"] for game in schedule if is_finished(game) for side in ("homeTeam", "awayTeam")
    )
    before = {row["team_id"]: row["games_played"] or 0 for row in stored_teams}
    for standing in standings:
        team, played = text(standing["teamAbbrev"]), standing["gamesPlayed"]
        if finished[team] < played - 1:  # one game can finish between the two requests
            faults.append(f"the schedule has {finished[team]} finished games for {team}, standings say {played}")
        if played < before.get(team_ids.get(team), 0):
            faults.append(f"standings show fewer games for {team} than are stored")
        if played and not (clubs[team]["skaters"] and clubs[team]["goalies"]):
            faults.append(f"club stats for {team} are empty")
    return faults


def game_fault(game: dict, shots: list[dict]) -> str | None:
    """Why this game's shots can't be the whole game, judged against its own score and shot count."""
    score = {side: game[f"{side}_score"] for side in ("home", "away")}
    if None in score.values():
        return "no final score"
    if game["last_period_type"] == "SO":
        score[max(score, key=score.get)] -= 1
    for side, expected in score.items():
        mine = [shot["result"] for shot in shots if shot["team_abbrev"] == game[f"{side}_abbrev"]]
        if mine.count("goal") != expected:
            return f"{mine.count('goal')} {side} goals in shots, score says {expected}"
        on_goal, reported = mine.count("goal") + mine.count("save"), game[f"{side}_stats"]["sog"]
        if on_goal < reported:
            return f"{on_goal} {side} shots on goal in shots, team stats say {reported}"
    return None


def career_games(career: dict, season_id: int, this_season=True) -> int:
    return sum(
        row["games_played"] or 0 for row in career["seasons"] if (row["season_id"] == season_id) == this_season
    )


def career_current(career: dict | None, season_id: int, played: int) -> bool:
    """Whether a stored career covers the games club stats say the player has this season."""
    if not career:
        return False
    if career["totals"] is None:
        return not played and not career["seasons"]
    return set(transforms.CAREER_TOTALS) <= set(career["totals"]) and career_games(career, season_id) >= played


def totals_agree(career: dict) -> bool:
    """The career total matches the season rows, or trails them by the game the NHL hasn't added yet."""
    rows = career_games(career, None, False)
    return 0 <= rows - (career["totals"].get("games_played") or 0) <= 1


def career_shrank(new: dict, old: dict | None, season_id: int, played: int) -> bool:
    if not old:
        return False
    if old["totals"] and not new["totals"]:
        return True
    removed = career_games(old, season_id) - career_games(new, season_id)
    if removed > 0 and career_games(new, season_id) != played:  # a correction agrees with club stats
        return True
    past = career_games(old, season_id, False) - career_games(new, season_id, False)
    if past > 0 and not (past <= SMALL_CORRECTION and new["totals"] and totals_agree(new)):
        return True
    if old["totals"] and new["totals"]:
        allowed = max(removed, 0) + max(past, 0)
        return (new["totals"].get("games_played") or 0) < (old["totals"].get("games_played") or 0) - allowed
    return False


def find_gaps(games, shots, game_metrics, clubs) -> list[str]:
    """What a finished season-to-date should contain but doesn't."""
    by_game = {}
    for shot in shots:
        by_game.setdefault(shot["game_id"], []).append(shot)
    dressed = Counter(row["game_id"] for row in game_metrics)

    gaps, unserved = [], []
    for game in games:
        if game["state"] != "OFF" or game["home_stats"] is None:
            continue
        game_id = game["game_id"]
        fault = game_fault(game, by_game.get(game_id, []))
        if fault:
            gaps.append(f"game {game_id}: {fault}")
        if dressed[game_id] < MIN_DRESSED:
            gaps.append(f"game {game_id}: only {dressed[game_id]} players have a game log")

    logged = Counter(row["player_id"] for row in game_metrics)
    listed = Counter()
    for club in clubs.values():
        for group in ("skaters", "goalies"):
            for player in club[group]:
                listed[player["playerId"]] += player["gamesPlayed"]
    for player_id, played in listed.items():
        if logged[player_id] >= played:
            continue
        short = f"player {player_id}: {logged[player_id]} games logged, NHL totals say {played}"
        # Stored rows are never dropped by a short log, so none at all means there never was one.
        (gaps if logged[player_id] else unserved).append(short)
    if len(unserved) > MAX_UNSERVED:
        return gaps + unserved
    for short in unserved:
        print("Warning: the NHL has never served this player's game log.", short)
    return gaps
