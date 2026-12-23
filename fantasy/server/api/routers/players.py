from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException, Query, Response

from .. import store
from ..cache import (
    CACHE,
    CACHE_BY_ID,
    build_career_players,
    current_team,
    name_matches,
    points_pace_change,
)
from ..common import LIST_CACHE_CONTROL, cached, num, optional, players_index
from ..og_image import generate_player_card

router = APIRouter()


def _build_season_players() -> List[Dict[str, Any]]:
    cache_by_id = CACHE_BY_ID

    # Only the current (latest loaded) season is relevant to the season-scope list.
    # Filtering server-side avoids pulling every player's full season history, which
    # also keeps us well under PostgREST's 1000-row response cap.
    season_id = store.latest_season("player_season_stats", "goalie_season_stats")
    if not season_id:
        return CACHE

    players_by_id = players_index()

    skater_rows = store.rows("player_season_stats", eq={"season_id": season_id})
    goalie_rows = store.rows("goalie_season_stats", eq={"season_id": season_id})

    previous_id = _previous_season_id(season_id)
    previous_rows = [
        *store.rows("player_season_stats", "player_id, season_id, games_played, points", eq={"season_id": previous_id}),
        *store.rows("goalie_season_stats", "player_id, season_id, games_played, points", eq={"season_id": previous_id}),
    ]
    previous_by_player = {r.get("player_id"): r for r in previous_rows}

    # Track which player_ids are goalies so we can assign position="G"
    goalie_ids: set = {row.get("player_id") for row in goalie_rows if row.get("player_id") is not None}

    # (player_id, season_id) is unique, so one row per player for this season.
    latest_by_player: Dict[int, Dict[str, Any]] = {}
    for row in skater_rows + goalie_rows:
        player_id = row.get("player_id")
        if player_id is None:
            continue
        latest_by_player[player_id] = row

    if not latest_by_player:
        return CACHE

    rows = []
    for player_id, row in latest_by_player.items():
        db_row = players_by_id.get(player_id) or {}
        cache_row = cache_by_id.get(player_id) or {}
        # For skaters, prefer position_code from the season stats row (comes directly from NHL API).
        # For goalies (no position_code in goalie_season_stats), use "G".
        if player_id in goalie_ids:
            position = db_row.get("position") or cache_row.get("position") or "G"
        else:
            position = row.get("position_code") or db_row.get("position") or cache_row.get("position")
        previous = previous_by_player.get(player_id) or {}
        rows.append({
            "id": player_id,
            "Player ID": player_id,
            "firstName": db_row.get("first_name") or cache_row.get("firstName") or "",
            "lastName": db_row.get("last_name") or cache_row.get("lastName") or "",
            "headshot": db_row.get("headshot") or cache_row.get("headshot"),
            "position": position,
            "teamAbbr": current_team(row.get("team_abbrev")) or cache_row.get("teamAbbr"),
            "gamesPlayed": int(num(row.get("games_played"))),
            "goals": int(num(row.get("goals"))),
            "assists": int(num(row.get("assists"))),
            "points": int(num(row.get("points"))),
            "pointsPaceChange": None if player_id in goalie_ids else points_pace_change(
                row.get("games_played"), row.get("points"),
                previous.get("games_played"), previous.get("points"),
            ),
        })
    return rows


@router.get("/players")
def players(response: Response,
            q: str = Query(default=""),
            page: int = Query(default=1, ge=1),
            limit: int = Query(default=20, ge=1),
            position: str = Query(default=""),
            team: str = Query(default=""),
            sort_by: str = Query(default="points"),
            sort_order: str = Query(default="desc"),
            stats_scope: str = Query(default="season", pattern="^(season|career)$")
            ) -> Dict[str, Any]:
    response.headers["Cache-Control"] = LIST_CACHE_CONTROL
    # CACHE holds career totals (see build_career_players).
    if stats_scope == "career":
        filtered = CACHE if CACHE else build_career_players()
    else:
        filtered = cached("season_players", _build_season_players)

    # search by name
    if q:
        filtered = [p for p in filtered if name_matches(q, p.get("firstName"), p.get("lastName"))]

    # filter by position
    if position:
        filtered = [p for p in filtered if (p.get("position") or "").upper() == position.upper()]

    # filter by team
    if team:
        filtered = [p for p in filtered if (p.get("teamAbbr") or "").upper() == team.upper()]

    # sorting
    valid_sort_fields = ["points", "goals", "assists", "gamesPlayed", "firstName", "lastName", "pointsPaceChange"]
    if sort_by in valid_sort_fields:
        reverse = sort_order.lower() == "desc"
        if sort_by == "pointsPaceChange":
            # Players with no fair comparison (rookies, small samples) always go last.
            ranked = [p for p in filtered if p.get(sort_by) is not None]
            unranked = [p for p in filtered if p.get(sort_by) is None]
            filtered = sorted(ranked, key=lambda p: p[sort_by], reverse=reverse) + unranked
        elif sort_by in {"firstName", "lastName"}:
            filtered = sorted(filtered, key=lambda p: (p.get(sort_by) or "").lower(), reverse=reverse)
        else:
            filtered = sorted(filtered, key=lambda p: p.get(sort_by) or 0, reverse=reverse)

    total = len(filtered)

    # pagination
    start = (page - 1) * limit
    end = start + limit
    page_data = filtered[start:end]

    return {
        "data": page_data,
        "page": page,
        "limit": limit,
        "total": total
    }


@router.get("/players/{player_id}")
def get_player(player_id: int) -> Dict[str, Any]:
    """Return a single player by ID."""
    player = CACHE_BY_ID.get(player_id)
    if player is not None:
        return {"player": player}
    raise HTTPException(status_code=404, detail="Player not found")


def _build_radar_context(season_type: str) -> Dict[str, Any]:
    if season_type == "goalie":
        table = "goalie_season_stats"
        fields = "player_id, season_id, games_played, wins, save_pct, goals_against_average, shutouts, games_started, shots_against"
    else:
        table = "player_season_stats"
        fields = "player_id, season_id, games_played, goals, assists, shooting_pct, toi_per_game, pp_points, plus_minus"

    season_id = store.latest_season(table)
    if season_id == 0:
        return {"season_type": season_type, "season_id": None, "count": 0, "players": []}

    rows = store.rows(table, fields, eq={"season_id": season_id}, gte={"games_played": 10})
    players = []

    for row in rows:
        if season_type == "goalie":
            players.append({
                "player_id": row.get("player_id"),
                "games_played": num(row.get("games_played")),
                "wins": optional(row.get("wins")),
                "save_pct": optional(row.get("save_pct")),
                "goals_against_average": optional(row.get("goals_against_average")),
                "shutouts": optional(row.get("shutouts")),
                "games_started": optional(row.get("games_started")),
                "shots_against": optional(row.get("shots_against")),
            })
        else:
            players.append({
                "player_id": row.get("player_id"),
                "games_played": num(row.get("games_played")),
                "goals": optional(row.get("goals")),
                "assists": optional(row.get("assists")),
                "shooting_pct": optional(row.get("shooting_pct")),
                "toi_per_game": optional(row.get("toi_per_game")),
                "pp_points": optional(row.get("pp_points")),
                "plus_minus": optional(row.get("plus_minus")),
            })

    return {
        "season_type": season_type,
        "season_id": season_id,
        "count": len(players),
        "players": players,
    }


def _radar_context(season_type: str) -> Dict[str, Any]:
    return cached(f"radar_context:{season_type}", lambda: _build_radar_context(season_type))


@router.get("/player-radar-context")
def player_radar_context(
    season_type: str = Query(default="skater", pattern="^(skater|goalie)$")
) -> Dict[str, Any]:
    return _radar_context(season_type)


def _career_rows(player_id: int, table: str) -> List[Dict[str, Any]]:
    """Every regular-season row stored for the player, newest first."""
    return store.rows(table, eq={"player_id": player_id}, order=(("season_id", True),))


def _previous_season_id(season_id: int) -> int:
    # Season ids are YYYYyyyy, so 20262027 -> 20252026.
    return season_id - 10001


def _load_recent_games(player_id: int, table: str, limit: int = 10) -> List[Dict[str, Any]]:
    return store.rows_or_empty(table, eq={"player_id": player_id}, order=(("game_date", True),), limit=limit)


def _build_skater_form(games: List[Dict[str, Any]]) -> Dict[str, Any]:
    last5 = games[:5]
    gp = len(last5)
    if gp == 0:
        return {"games": 0, "goals": 0, "assists": 0, "points": 0, "shots": 0, "points_per_game": 0.0}
    goals = sum(int(num(g.get("goals"))) for g in last5)
    assists = sum(int(num(g.get("assists"))) for g in last5)
    points = sum(int(num(g.get("points"))) for g in last5)
    shots = sum(int(num(g.get("shots"))) for g in last5)
    return {
        "games": gp,
        "goals": goals,
        "assists": assists,
        "points": points,
        "shots": shots,
        "points_per_game": round(points / gp, 2),
    }


def _build_goalie_form(games: List[Dict[str, Any]]) -> Dict[str, Any]:
    last5 = games[:5]
    gp = len(last5)
    if gp == 0:
        return {"games": 0, "wins": 0, "losses": 0, "ot_losses": 0, "save_pct": 0.0, "gaa": 0.0}
    wins = sum(1 for g in last5 if g.get("decision") == "W")
    losses = sum(1 for g in last5 if g.get("decision") == "L")
    ot_losses = sum(1 for g in last5 if g.get("decision") == "OTL")
    goals_against = sum(num(g.get("goals_against")) for g in last5)
    shots_against = sum(num(g.get("shots_against")) for g in last5)
    save_pct = (shots_against - goals_against) / shots_against if shots_against > 0 else 0.0
    gaa = goals_against / gp
    return {
        "games": gp,
        "wins": wins,
        "losses": losses,
        "ot_losses": ot_losses,
        "save_pct": round(save_pct, 3),
        "gaa": round(gaa, 2),
    }


def _build_home_away_splits(games: List[Dict[str, Any]], is_goalie: bool) -> Dict[str, Any]:
    home_games = [g for g in games if g.get("home_road") == "H"]
    away_games = [g for g in games if g.get("home_road") == "R"]

    def skater_block(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
        gp = len(rows)
        points = sum(int(num(g.get("points"))) for g in rows)
        goals = sum(int(num(g.get("goals"))) for g in rows)
        assists = sum(int(num(g.get("assists"))) for g in rows)
        return {
            "games": gp,
            "goals": goals,
            "assists": assists,
            "points": points,
            "points_per_game": round(points / gp, 2) if gp else 0.0,
        }

    def goalie_block(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
        gp = len(rows)
        goals_against = sum(num(g.get("goals_against")) for g in rows)
        shots_against = sum(num(g.get("shots_against")) for g in rows)
        save_pct = (shots_against - goals_against) / shots_against if shots_against > 0 else 0.0
        return {
            "games": gp,
            "save_pct": round(save_pct, 3),
            "gaa": round(goals_against / gp, 2) if gp else 0.0,
        }

    block = goalie_block if is_goalie else skater_block
    return {"home": block(home_games), "away": block(away_games)}


@router.get("/players/{player_id}/detail")
def player_detail(player_id: int) -> Dict[str, Any]:
    found = store.rows("players", eq={"player_id": player_id}, limit=1)
    player_row = found[0] if found else None

    cache_row = CACHE_BY_ID.get(player_id)
    if not player_row and not cache_row:
        raise HTTPException(status_code=404, detail="Player not found")

    position = (player_row or {}).get("position") or (cache_row or {}).get("position")
    is_goalie = str(position or "").upper() == "G"

    season_table = "goalie_season_stats" if is_goalie else "player_season_stats"
    games_table = "goalie_game_stats" if is_goalie else "player_game_stats"

    career = _career_rows(player_id, season_table)
    season = career[0] if career else {}
    previous_id = _previous_season_id(int(season["season_id"])) if season else None
    previous_season = next((r for r in career if int(r["season_id"]) == previous_id), {})
    # TODO(#8): Add `games_limit` query param so Player Detail can fetch full-season logs for heatmap/timeline.
    recent_games = _load_recent_games(player_id, games_table, limit=10)
    form = _build_goalie_form(recent_games) if is_goalie else _build_skater_form(recent_games)
    splits = _build_home_away_splits(recent_games, is_goalie=is_goalie)

    player_payload = {
        "id": player_id,
        "firstName": (player_row or {}).get("first_name") or (cache_row or {}).get("firstName"),
        "lastName": (player_row or {}).get("last_name") or (cache_row or {}).get("lastName"),
        "position": position,
        "teamAbbr": current_team((season or {}).get("team_abbrev")) or (cache_row or {}).get("teamAbbr"),
        "headshot": (player_row or {}).get("headshot") or (cache_row or {}).get("headshot"),
        "birthDate": (player_row or {}).get("birth_date"),
        "birthCity": (player_row or {}).get("birth_city"),
        "birthCountry": (player_row or {}).get("birth_country"),
        "heightCm": (player_row or {}).get("height_cm"),
        "weightKg": (player_row or {}).get("weight_kg"),
        "shootsCatches": (player_row or {}).get("shoots_catches"),
        "draftYear": (player_row or {}).get("draft_year"),
        "draftRound": (player_row or {}).get("draft_round"),
        "draftOverallPick": (player_row or {}).get("draft_overall_pick"),
    }

    return {
        "player": player_payload,
        "season_type": "goalie" if is_goalie else "skater",
        "season": season,
        "previous_season": previous_season,
        "career": career,
        "form_last_5": form,
        "home_away_splits": splits,
        "recent_games": recent_games,
    }


@router.get("/players/{player_id}/og-image")
def player_og_image(player_id: int):
    """Generate a trading-card style OG image for a player."""
    detail = player_detail(player_id)
    player = detail["player"]
    season = detail.get("season") or {}
    season_type = detail.get("season_type", "skater")
    is_goalie = season_type == "goalie"

    league_players = _radar_context("goalie" if is_goalie else "skater")["players"]

    png_bytes = generate_player_card(player, season, season_type, league_players)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=600"},
    )
