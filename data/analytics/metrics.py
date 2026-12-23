"""Season metrics, percentiles, team ranks and the league shot-density grid."""
from collections import defaultdict

from analytics.games import is_high_danger
from analytics.xg import danger

SKATER_METRICS = (
    "points_60", "goals_60", "primary_points_60", "assists_60", "pp_points_gp",
    "xg_60", "gax", "shots_60", "attempts_60", "hd_60", "xg_per_shot",
    "max_speed", "bursts_60", "top_shot_speed", "distance_60",
    "oz_time", "dz_time", "oz_starts",
)
GOALIE_METRICS = (
    "gsax", "gsax_60", "save_pct", "hd_save_pct", "md_save_pct", "ld_save_pct",
    "quality_start_pct", "shots_faced_60", "xga_60",
)
TEAM_METRICS = (
    "points_pct", "xgf_pct", "xgf_gp", "xga_gp", "gf_gp", "ga_gp",
    "hd_share", "gax", "gsax", "pp_pct", "pk_pct", "faceoff_pct",
)
LOWER_IS_BETTER = {"dz_time", "xga_gp", "ga_gp"}
QUALIFY_SKATER = (10, 100 * 60)  # games, seconds
QUALIFY_GOALIE_SECONDS = 300 * 60
CELL_FT = 5
DENSITY_MIN_X = 25


def position_group(position: str) -> str:
    return position if position in ("D", "G") else "F"


def ratio(top, bottom, scale=1, digits=4):
    return round(top / bottom * scale, digits) if bottom else None


def skater_values(games: list[dict], season_row: dict, unblocked: list[dict], edge: dict) -> dict:
    total = lambda key: sum(game[key] or 0 for game in games)  # noqa: E731
    per_60 = lambda amount: ratio(amount, total("toi_seconds"), 3600)  # noqa: E731
    open_net = [shot for shot in unblocked if not shot["empty_net"]]
    return {
        "points_60": per_60(total("points")),
        "goals_60": per_60(total("goals")),
        "primary_points_60": per_60(total("goals") + total("primary_assists")),
        "assists_60": per_60(total("assists")),
        "pp_points_gp": None if season_row.get("pp_points") is None else ratio(season_row["pp_points"], len(games)),
        "xg_60": per_60(total("xg")),
        "gax": round(total("goals") - total("xg"), 2),
        "shots_60": per_60(total("shots")),
        "attempts_60": per_60(total("attempts")),
        "hd_60": per_60(total("hd_chances")),
        "xg_per_shot": ratio(sum(shot["xg"] for shot in open_net), len(open_net)),
        **{key: edge.get(key) for key in SKATER_METRICS[SKATER_METRICS.index("max_speed"):]},
    }


def goalie_values(games: list[dict], season_row: dict, faced: list[dict], league_save_pct: float) -> dict:
    total = lambda key: sum(game[key] or 0 for game in games)  # noqa: E731
    by_danger = defaultdict(lambda: [0, 0])  # saves, shots on goal
    for shot in faced:
        if shot["result"] in ("save", "goal"):
            bucket = by_danger[danger(shot["xg"])]
            bucket[0] += shot["result"] == "save"
            bucket[1] += 1
    starts = [g for g in games if g["started"]]
    quality = sum(is_quality_start(g, league_save_pct) for g in starts)
    gsax = total("xga") - total("goals_against")
    seconds = total("toi_seconds")
    return {
        "gsax": round(gsax, 2),
        "gsax_60": ratio(gsax, seconds, 3600),
        "save_pct": season_row.get("save_pct"),
        "hd_save_pct": ratio(*by_danger["high"]),
        "md_save_pct": ratio(*by_danger["medium"]),
        "ld_save_pct": ratio(*by_danger["low"]),
        "quality_start_pct": ratio(quality, len(starts)),
        "shots_faced_60": ratio(total("shots_faced"), seconds, 3600),
        "xga_60": ratio(total("xga"), seconds, 3600),
    }


def is_quality_start(game: dict, league_save_pct: float) -> bool:
    """Save % at or above the league average, or .885 when facing 20 shots or fewer."""
    shots = game["shots_faced"]
    if not shots:
        return False
    bar = min(league_save_pct, 0.885) if shots <= 20 else league_save_pct
    return (shots - game["goals_against"]) / shots >= bar


def percentiles(population: list[float], value: float, lower_is_better: bool) -> int | None:
    """0-100 rank of value within population (which includes it); ties share the middle."""
    if len(population) < 2:
        return None
    below = sum(other < value for other in population)
    ties = sum(other == value for other in population) - 1
    share = (below + ties / 2) / (len(population) - 1)
    return round(100 * (1 - share if lower_is_better else share))


def add_percentiles(rows: list[dict]) -> None:
    """Rank each qualified player against qualified players of the same position group."""
    groups = defaultdict(list)
    for row in rows:
        if row["qualified"]:
            groups[row["position_group"]].append(row)
    populations = {
        (group, metric): [r["values"][metric] for r in members if r["values"][metric] is not None]
        for group, members in groups.items()
        for metric in members[0]["values"]
    }
    for row in rows:
        row["percentiles"] = {
            metric: percentiles(populations[row["position_group"], metric], value, metric in LOWER_IS_BETTER)
            if row["qualified"] and value is not None else None
            for metric, value in row["values"].items()
        }


def player_metrics(season_id, game_rows, shots, positions, season_rows, edge) -> list[dict]:
    """game_rows carry `started` for goalies; season_rows are the existing season-stat rows by player id."""
    by_player = defaultdict(list)
    for row in game_rows:
        by_player[row["player_id"]].append(row)
    taken, faced = defaultdict(list), defaultdict(list)
    for shot in shots:
        if shot["xg"] is not None:
            taken[shot["shooter_id"]].append(shot)
            faced[shot["goalie_id"]].append(shot)
    saves = sum(g["shots_faced"] - g["goals_against"] for g in game_rows if g["role"] == "goalie")
    league_save_pct = saves / (sum(g["shots_faced"] or 0 for g in game_rows) or 1)

    rows = []
    for player_id, games in by_player.items():
        games.sort(key=lambda g: (g["game_date"], g["game_id"]))
        goalie = games[0]["role"] == "goalie"
        season_row = season_rows.get(player_id, {})
        seconds = sum(g["toi_seconds"] for g in games)
        group = "G" if goalie else position_group(positions.get(player_id) or season_row.get("position_code"))
        if goalie:
            values = goalie_values(games, season_row, faced[player_id], league_save_pct)
            qualified = seconds >= QUALIFY_GOALIE_SECONDS
        else:
            values = skater_values(games, season_row, taken[player_id], edge.get(player_id, {}))
            qualified = len(games) >= QUALIFY_SKATER[0] and seconds >= QUALIFY_SKATER[1]
        rows.append({
            "player_id": player_id,
            "season_id": season_id,
            "team_abbrev": games[-1]["team_abbrev"],
            "position_group": group,
            "games_played": len(games),
            "toi_seconds": seconds,
            "qualified": qualified,
            "values": values,
        })
    add_percentiles(rows)
    return rows


def team_metrics(season_id, games: list[dict], shots: list[dict], standings: list[dict]) -> list[dict]:
    """standings are team_stats rows keyed by abbreviation under `team_abbrev`."""
    totals = defaultdict(lambda: defaultdict(float))
    for game in games:
        if game["home_stats"] is None:
            continue
        for side, other in (("home", "away"), ("away", "home")):
            team = totals[game[f"{side}_abbrev"]]
            for prefix, stats in (("", game[f"{side}_stats"]), ("opp_", game[f"{other}_stats"])):
                for key, value in stats.items():
                    team[prefix + key] += value
    for shot in shots:
        shooting, defending = totals[shot["team_abbrev"]], totals[shot["opponent_abbrev"]]
        if shot["xg"] is None:
            continue
        shooting["goals_shot"] += shot["result"] == "goal"
        shooting["hd_for"] += is_high_danger(shot)
        defending["hd_against"] += is_high_danger(shot)
        if not shot["empty_net"]:
            defending["xg_faced"] += shot["xg"]
            defending["goals_faced"] += shot["result"] == "goal"

    rows = []
    for record in standings:
        t, gp = totals[record["team_abbrev"]], record["games_played"]
        rows.append({
            "team_abbrev": record["team_abbrev"],
            "season_id": season_id,
            "games_played": gp,
            "values": {
                "points_pct": ratio(record["points"], 2 * gp),
                "xgf_pct": ratio(t["xg"], t["xg"] + t["opp_xg"]),
                "xgf_gp": ratio(t["xg"], gp),
                "xga_gp": ratio(t["opp_xg"], gp),
                "gf_gp": ratio(record["goals_for"], gp),
                "ga_gp": ratio(record["goals_against"], gp),
                "hd_share": ratio(t["hd_for"], t["hd_for"] + t["hd_against"]),
                "gax": round(t["goals_shot"] - t["xg"], 2),
                "gsax": round(t["xg_faced"] - t["goals_faced"], 2),
                "pp_pct": ratio(t["pp_goals"], t["pp_opps"]),
                "pk_pct": None if not t["opp_pp_opps"] else round(1 - t["opp_pp_goals"] / t["opp_pp_opps"], 4),
                "faceoff_pct": ratio(t["faceoff_wins"], t["faceoffs"]),
            },
        })
    for row in rows:
        row["ranks"] = {
            metric: None if value is None else 1 + sum(
                other is not None and (other < value if metric in LOWER_IS_BETTER else other > value)
                for other in (r["values"][metric] for r in rows)
            )
            for metric, value in row["values"].items()
        }
    return rows


def shot_density(shots: list[dict], groups: dict, toi_by_group: dict) -> dict:
    """{"F"|"D": grid of unblocked attempts per 5 ft cell}; groups maps player id to position group."""
    cells = defaultdict(int)
    for shot in shots:
        if shot["xg"] is None or shot["empty_net"] or shot["x"] < DENSITY_MIN_X:
            continue
        column = min(int((shot["x"] - DENSITY_MIN_X) // CELL_FT), (100 - DENSITY_MIN_X) // CELL_FT - 1)
        line = min(int((shot["y"] + 42.5) // CELL_FT), 16)
        cell = DENSITY_MIN_X + CELL_FT * (column + 0.5), -42.5 + CELL_FT * (line + 0.5)
        cells[(groups.get(shot["shooter_id"]), *cell)] += 1
    return {
        group: {
            "cell_ft": CELL_FT,
            "skater_hours": round(toi_by_group.get(group, 0) / 3600, 1),
            "cells": [[x, y, n] for (g, x, y), n in sorted(cells.items(), key=str) if g == group],
        }
        for group in ("F", "D")
    }
