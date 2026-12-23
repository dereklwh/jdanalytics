"""games rows, and the per-player-per-game rows built from game logs and shots."""
from collections import defaultdict

from analytics.xg import HIGH_DANGER

PAIRS = {"sog": "sog", "hits": "hits", "blocks": "blockedShots", "giveaways": "giveaways",
         "takeaways": "takeaways", "pim": "pim"}


def game_row(game: dict, season_id: int, rail: dict | None) -> dict:
    """One games row from a schedule entry; stats stay null until the game is finished."""
    home, away = game["homeTeam"], game["awayTeam"]
    return {
        "game_id": game["id"],
        "season_id": season_id,
        "game_date": game["gameDate"],
        "start_time_utc": game["startTimeUTC"],
        "state": game["gameState"],
        "home_abbrev": home["abbrev"],
        "away_abbrev": away["abbrev"],
        "home_score": home.get("score") if rail is not None else None,
        "away_score": away.get("score") if rail is not None else None,
        "last_period_type": game.get("gameOutcome", {}).get("lastPeriodType") if rail is not None else None,
        "home_stats": None if rail is None else team_stats_from_rail(rail, "home"),
        "away_stats": None if rail is None else team_stats_from_rail(rail, "away"),
    }


def team_stats_from_rail(rail: dict, side: str) -> dict:
    stats = {key: rail[category][side] for key, category in PAIRS.items()}
    stats["faceoff_wins"], stats["faceoffs"] = (int(v) for v in rail["faceoffWins"][side].split("/"))
    stats["pp_goals"], stats["pp_opps"] = (int(v) for v in rail["powerPlay"][side].split("/"))
    return stats


def add_shot_totals(games: list[dict], shots: list[dict]) -> None:
    """Fill xg, attempts and hd_chances into each finished game's team stats."""
    totals = defaultdict(lambda: {"xg": 0.0, "attempts": 0, "hd_chances": 0})
    for shot in shots:
        total = totals[shot["game_id"], shot["team_abbrev"]]
        total["attempts"] += 1
        total["xg"] += shot["xg"] or 0
        total["hd_chances"] += is_high_danger(shot)
    for game in games:
        for side in ("home", "away"):
            stats = game[f"{side}_stats"]
            if stats is not None:
                total = totals[game["game_id"], game[f"{side}_abbrev"]]
                game[f"{side}_stats"] = {**stats, **total, "xg": round(total["xg"], 3)}


def is_high_danger(shot: dict) -> bool:
    return not shot["empty_net"] and (shot["xg"] or 0) >= HIGH_DANGER


def toi_seconds(toi: str | None) -> int:
    if not toi:
        return 0
    minutes, seconds = toi.split(":")
    return int(minutes) * 60 + int(seconds)


def log_row(player_id: int, season_id: int, role: str, entry: dict) -> dict:
    """The parts of a player_game_metrics row that come from the NHL game log."""
    goalie = role == "goalie"
    goals, assists = entry.get("goals", 0), entry.get("assists", 0)
    return {
        "player_id": player_id,
        "game_id": entry["gameId"],
        "season_id": season_id,
        "game_date": entry["gameDate"],
        "team_abbrev": entry["teamAbbrev"],
        "opponent_abbrev": entry["opponentAbbrev"],
        "home": entry["homeRoadFlag"] == "H",
        "role": role,
        "toi_seconds": toi_seconds(entry.get("toi")),
        "goals": goals,
        "assists": assists,
        "points": goals + assists,
        "shots": None if goalie else entry.get("shots", 0),
        "shots_faced": entry.get("shotsAgainst", 0) if goalie else None,
        "goals_against": entry.get("goalsAgainst", 0) if goalie else None,
        "decision": entry.get("decision") if goalie else None,
        "faceoff_wins": None,
        "faceoffs": None,
    }


def add_shot_metrics(rows: list[dict], shots: list[dict]) -> None:
    """Derive every shot-based column, so a new xG model or a late game never leaves stale values."""
    shooting = defaultdict(lambda: {"attempts": 0, "xg": 0.0, "hd_chances": 0})
    primary = defaultdict(int)
    faced = defaultdict(float)
    for shot in shots:
        game = shot["game_id"]
        mine = shooting[game, shot["shooter_id"]]
        mine["attempts"] += 1
        mine["xg"] += shot["xg"] or 0
        mine["hd_chances"] += is_high_danger(shot)
        if shot["result"] == "goal" and shot["assist1_id"]:
            primary[game, shot["assist1_id"]] += 1
        if shot["goalie_id"] and shot["xg"] is not None:
            faced[game, shot["goalie_id"]] += shot["xg"]

    for row in rows:
        key = row["game_id"], row["player_id"]
        mine = shooting.get(key, {"attempts": 0, "xg": 0.0, "hd_chances": 0})
        goalie = row["role"] == "goalie"
        row.update(mine, xg=round(mine["xg"], 3), primary_assists=primary.get(key, 0))
        row["xga"] = round(faced.get(key, 0.0), 3) if goalie else None
        row["gsax"] = round(faced.get(key, 0.0) - row["goals_against"], 3) if goalie else None
