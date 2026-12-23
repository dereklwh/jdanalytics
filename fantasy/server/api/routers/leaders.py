"""League-wide views: metric catalogue, leaderboard rows and the xG model card."""
from typing import Any, Dict, Optional

from fastapi import APIRouter, Query, Response

from .. import metrics, store
from ..cache import name_matches
from ..common import (
    LIST_CACHE_CONTROL,
    SEASON_QUERY,
    latest_season,
    player_ref,
    players_index,
    season_rows,
    season_stats,
)

router = APIRouter()


@router.get("/metrics")
def metric_catalogue(response: Response) -> Dict[str, Any]:
    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    return {"skater": metrics.SKATER, "goalie": metrics.GOALIE, "team": metrics.TEAM}


@router.get("/leaders")
def leaders(
    response: Response,
    group: str = Query(default="S", pattern="^(F|D|G|S)$"),
    team: str = Query(default="", pattern="^([A-Za-z]{3})?$"),
    min_gp: int = Query(default=0, ge=0, le=200),
    q: str = Query(default="", max_length=60),
    season: Optional[int] = SEASON_QUERY,
) -> Dict[str, Any]:
    season_id = season or latest_season("player_metrics")
    groups = ("F", "D") if group == "S" else (group,)
    index = players_index()
    totals = season_stats(season_id)

    players = []
    for row in season_rows("player_metrics", season_id):
        player_id = row["player_id"]
        if row.get("position_group") not in groups or (row.get("games_played") or 0) < min_gp:
            continue
        if team and row.get("team_abbrev") != team.upper():
            continue
        if q and not name_matches(q, (index.get(player_id) or {}).get("first_name"), (index.get(player_id) or {}).get("last_name")):
            continue
        official = totals.get(player_id) or {}
        players.append({
            **player_ref(player_id, row.get("team_abbrev"), row.get("position_group")),
            "games_played": row.get("games_played"),
            "toi_seconds": row.get("toi_seconds"),
            "qualified": bool(row.get("qualified")),
            "goals": official.get("goals"),
            "assists": official.get("assists"),
            "points": official.get("points"),
            "values": row.get("values") or {},
            "percentiles": row.get("percentiles") or {},
        })

    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    return {"season_id": season_id, "group": group, "players": players}


@router.get("/model")
def model(response: Response) -> Dict[str, Any]:
    found = store.rows("model_meta", eq={"key": "xg_card"}, limit=1)
    if not found:
        raise store.TableMissing("model_meta")
    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    return found[0]["data"]
