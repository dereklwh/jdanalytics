"""The daily page: tonight's games and who is standing out, hot, cold or due."""
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Response

from ..cache import timed_get, timed_set
from ..common import (
    cached,
    latest_season,
    player_ref,
    season_games,
    season_rows,
    season_stats,
    team_results,
    xgf_share,
)
from ..nhl_teams import TEAM_NAMES
from ..store import rows
from .teams import official_records, team_record

router = APIRouter()

EASTERN = ZoneInfo("America/New_York")
SCHEDULE_URL = "https://api-web.nhle.com/v1/schedule/{}"
SCHEDULE_TIMEOUT = 3.0
SCHEDULE_TTL = 60
GAME_TYPES = {2, 3}
LIVE_STATES = {"LIVE", "CRIT"}
# The NHL sometimes leaves a game marked live; no game really runs this long.
MAX_LIVE = timedelta(hours=8)

LIST_SIZE = 5
RECENT_DAYS = 45
ACTIVE_DAYS = 14
# Sample floors that keep the lists from being noise.
MIN_SEASON_GP = 15
MIN_SWING = 2.5
MIN_HOT_POINTS = 5
MIN_COLD_RATE = 0.6
MIN_DUE_GAMES = 8
MIN_DUE_XG = 3.0
MIN_DUE_GAP = 2.0
MIN_STANDOUT_SHOTS = 20
MIN_STANDOUT_GSAX = 1.5


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def eastern_today(now: Optional[datetime] = None) -> date:
    return (now or utc_now()).astimezone(EASTERN).date()


def _still_going(game: Dict, now: datetime) -> bool:
    start = game.get("start_time_utc")
    if game["state"] not in LIVE_STATES or not start:
        return False
    return now - datetime.fromisoformat(start) <= MAX_LIVE


def _nhl_schedule(start: str) -> Optional[Dict[str, List[Dict]]]:
    """{date: games} for the week from `start`, or None if the NHL can't be reached. Failures are held briefly too."""
    key = f"schedule:{start}"
    held = timed_get(key, SCHEDULE_TTL)
    if held is not None:
        return held["days"]
    try:
        reply = httpx.get(SCHEDULE_URL.format(start), timeout=SCHEDULE_TIMEOUT, follow_redirects=True)
        reply.raise_for_status()
        days = {
            week_day["date"]: [
                {
                    "game_id": g["id"],
                    "season_id": g.get("season"),
                    "start_time_utc": g.get("startTimeUTC"),
                    "state": g.get("gameState"),
                    "home": (g["homeTeam"]["abbrev"], g["homeTeam"].get("score")),
                    "away": (g["awayTeam"]["abbrev"], g["awayTeam"].get("score")),
                }
                for g in week_day["games"] if g.get("gameType") in GAME_TYPES
            ]
            for week_day in reply.json()["gameWeek"]
        }
    except (httpx.HTTPError, KeyError, TypeError, ValueError) as error:
        print(f"NHL schedule unavailable from {start}: {error}")
        days = None
    timed_set(key, {"days": days})
    return days


def _tonight(today: date, now: datetime) -> tuple:
    """(date shown, its games or None). Last night stays up while any of its games is still going."""
    yesterday = (today - timedelta(days=1)).isoformat()
    # Asking from yesterday covers both days in one call.
    days = _nhl_schedule(yesterday)
    if days is None:
        return today.isoformat(), None
    if any(_still_going(g, now) for g in days.get(yesterday, [])):
        return yesterday, days[yesterday]
    return today.isoformat(), days.get(today.isoformat(), [])


def _stored_games(games: List[Dict], day: str) -> List[Dict]:
    return [
        {
            "game_id": g["game_id"],
            "season_id": g.get("season_id"),
            "start_time_utc": g.get("start_time_utc"),
            "state": g.get("state"),
            "home": (g["home_abbrev"], g.get("home_score")),
            "away": (g["away_abbrev"], g.get("away_score")),
        }
        for g in games if str(g["game_date"]) == day
    ]


def _sides(season_id: int, games: List[Dict]):
    results = team_results(games)
    values = {r["team_abbrev"]: r.get("values") or {} for r in season_rows("team_metrics", season_id)}

    official = official_records(season_id)

    def side(abbrev: str, score) -> Dict[str, Any]:
        played = results.get(abbrev, [])
        return {
            "abbrev": abbrev,
            "name": TEAM_NAMES.get(abbrev, abbrev),
            "score": score,
            "record": team_record(official.get(abbrev), played),
            "xgf_pct": (values.get(abbrev) or {}).get("xgf_pct"),
            "last10_xgf_pct": xgf_share(played[-10:]),
            "last5": [g["result"] for g in played[-5:]],
        }

    return side


def _count(value, noun: str) -> str:
    return f"{value} {noun}{'' if value == 1 else 's'}"


def _mover(row: Dict, line: str, stats: Dict) -> Dict[str, Any]:
    group = "G" if row.get("role") == "goalie" else None
    return {**player_ref(row["player_id"], row.get("team_abbrev"), group), "line": line, "stats": stats}


def _standouts(last_night: List[Dict]) -> List[Dict]:
    scored = []
    for row in last_night:
        if row.get("role") == "goalie":
            faced, against, gsax = row.get("shots_faced"), row.get("goals_against"), row.get("gsax")
            if gsax is None or (faced or 0) < MIN_STANDOUT_SHOTS or gsax < MIN_STANDOUT_GSAX:
                continue
            line = f"{faced - against} saves on {faced} shots, {gsax:.1f} goals saved above expected"
            stats = {"saves": faced - against, "shots_faced": faced, "goals_against": against, "gsax": gsax}
            scored.append((gsax, row, line, stats))
            continue
        goals, assists = row.get("goals") or 0, row.get("assists") or 0
        if goals + assists < 2:
            continue
        parts = [_count(n, noun) for n, noun in ((goals, "goal"), (assists, "assist")) if n]
        stats = {"goals": goals, "assists": assists, "points": goals + assists, "xg": row.get("xg")}
        # Goals outweigh assists; chance quality breaks ties.
        score = goals * 1.5 + assists + (row.get("xg") or 0) * 0.1
        scored.append((score, row, " and ".join(parts), stats))
    scored.sort(key=lambda s: (-s[0], s[1]["player_id"]))
    return [_mover(row, line, stats) for _, row, line, stats in scored[:LIST_SIZE]]


def _trends(season_id: int, last_date: date) -> Dict[str, List[Dict]]:
    """Hot, cold and due skaters, from games up to the last game day."""
    recent: Dict[int, List[Dict]] = {}
    since = (last_date - timedelta(days=RECENT_DAYS)).isoformat()
    columns = "player_id, game_id, game_date, team_abbrev, role, goals, assists, points, xg"
    for row in rows("player_game_metrics", columns, eq={"season_id": season_id}, gte={"game_date": since}):
        if row.get("role") == "skater" and str(row["game_date"]) <= last_date.isoformat():
            recent.setdefault(row["player_id"], []).append(row)

    totals = season_stats(season_id)
    active_since = (last_date - timedelta(days=ACTIVE_DAYS)).isoformat()
    hot, cold, due = [], [], []
    for player_id, games in recent.items():
        games.sort(key=lambda g: (str(g["game_date"]), g["game_id"]))
        latest = games[-1]
        if str(latest["game_date"]) < active_since:
            continue

        season = totals.get(player_id) or {}
        played, scored = season.get("games_played") or 0, season.get("points")
        if len(games) >= 5 and played >= MIN_SEASON_GP and scored is not None:
            points = sum(g.get("points") or 0 for g in games[-5:])
            rate = scored / played
            swing = points - 5 * rate
            line = f"{_count(points, 'point')} in the last 5 games, {rate:.1f} per game this season"
            stats = {"points": points, "games": 5, "season_points_per_game": round(rate, 2)}
            if swing >= MIN_SWING and points >= MIN_HOT_POINTS:
                hot.append((swing, latest, line, stats))
            elif swing <= -MIN_SWING and rate >= MIN_COLD_RATE:
                cold.append((-swing, latest, line, stats))

        window = games[-10:]
        if len(window) >= MIN_DUE_GAMES:
            goals = sum(g.get("goals") or 0 for g in window)
            xg = sum(g.get("xg") or 0 for g in window)
            if xg >= MIN_DUE_XG and xg - goals >= MIN_DUE_GAP:
                line = f"{_count(goals, 'goal')} from {xg:.1f} expected in the last {len(window)} games"
                due.append((xg - goals, latest, line, {"goals": goals, "xg": round(xg, 2), "games": len(window)}))

    def top(found):
        found.sort(key=lambda f: (-f[0], f[1]["player_id"]))
        return [_mover(row, line, stats) for _, row, line, stats in found[:LIST_SIZE]]

    return {"hot": top(hot), "cold": top(cold), "due": top(due)}


def _movers(season_id: int, last_date: str) -> Dict[str, List[Dict]]:
    def build():
        last_night = rows("player_game_metrics", eq={"season_id": season_id, "game_date": last_date})
        return {"standouts": _standouts(last_night), **_trends(season_id, date.fromisoformat(last_date))}

    return cached(f"movers:{season_id}:{last_date}", build)


def _last_game_date(season_id: int, day: str) -> Optional[str]:
    """Latest day with player stats: a just-finished game can be listed before its stats are."""
    def build():
        latest = rows("player_game_metrics", "game_date", eq={"season_id": season_id},
                      order=(("game_date", True),), limit=1)
        return str(latest[0]["game_date"]) if latest else None

    last = cached(f"last_day:{season_id}", build)
    return min(last, day) if last else None


@router.get("/today")
def today(response: Response) -> Dict[str, Any]:
    now = utc_now()
    day, tonight = _tonight(eastern_today(now), now)
    # Movers come from the season with player stats, which lags tonight's on opening night.
    metrics_season = latest_season("player_metrics")
    last_date = _last_game_date(metrics_season, day) if metrics_season else None

    live = tonight is not None
    if tonight is None:
        schedule_season = latest_season("games")
        tonight = _stored_games(season_games(schedule_season), day) if schedule_season else []

    games = []
    if tonight:
        season_id = tonight[0]["season_id"] or latest_season("games")
        side = _sides(season_id, season_games(season_id))
        games = [
            {"game_id": g["game_id"], "start_time_utc": g["start_time_utc"], "state": g["state"],
             "home": side(*g["home"]), "away": side(*g["away"])}
            for g in tonight
        ]
    movers = _movers(metrics_season, last_date) if last_date else {"standouts": [], "hot": [], "cold": [], "due": []}

    response.headers["Cache-Control"] = "public, max-age=60"
    return {
        "date": day,
        "live": live,
        "games": games,
        "last_game_date": last_date,
        **movers,
    }
