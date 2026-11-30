import argparse
import os
from typing import Optional, List
from supabase import create_client
from dotenv import load_dotenv
from pydantic import BaseModel
from scrapers.scrape_teams import scrape_teams
from scrapers.scrape_players import scrape_players
from scrapers.scrape_skater_stats import scrape_skater_stats
from scrapers.scrape_goalie_stats import scrape_goalie_stats
from scrapers.scrape_game_logs import scrape_all_game_logs
from scrapers.season_config import season_label

load_dotenv()
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise RuntimeError(
        "Missing SUPABASE_URL or SUPABASE_KEY. Set them in environment or data/.env."
    )

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

REQUIRED_SCHEMA = {
    "seasons": ["season_id", "season_label"],
    "team_stats": ["team_id", "season_id", "points"],
    "players": ["player_id", "first_name", "last_name", "position"],
    "player_season_stats": ["player_id", "season_id", "points"],
    "goalie_season_stats": ["player_id", "season_id", "save_pct"],
    "player_game_stats": ["player_id", "game_id", "points"],
    "goalie_game_stats": ["player_id", "game_id", "save_pct"],
}


def validate_supabase_schema():
    for table, columns in REQUIRED_SCHEMA.items():
        try:
            supabase.table(table).select(",".join(columns)).limit(1).execute()
        except Exception as exc:
            raise RuntimeError(
                f"Supabase schema check failed for table '{table}'. "
                f"Expected columns: {', '.join(columns)}. "
                "Run data/migrations/20260213_pipeline_schema_upgrade.sql in Supabase SQL Editor."
            ) from exc

# ---------------------
# Pydantic Models
# ---------------------

class TeamStats(BaseModel):
    team_id: int
    season_id: int
    games_played: int
    wins: int
    losses: int
    ot_losses: int
    points: int
    goals_for: int
    goals_against: int
    goals_for_per_game: float
    goals_against_per_game: float
    shots_for_per_game: float
    shots_against_per_game: float
    power_play_pct: float
    penalty_kill_pct: float
    faceoff_win_pct: float
    team_full_name: str


class SeasonDimension(BaseModel):
    season_id: int
    season_label: str
    is_current: bool = False

class SkaterSeasonStats(BaseModel):
    player_id: int
    season_id: int
    team_abbrev: Optional[str] = None
    full_name: Optional[str] = None
    position_code: Optional[str] = None
    games_played: Optional[int] = None
    goals: Optional[int] = None
    assists: Optional[int] = None
    points: Optional[int] = None
    plus_minus: Optional[int] = None
    penalty_minutes: Optional[int] = None
    power_play_goals: Optional[int] = None
    pp_points: Optional[int] = None
    sh_goals: Optional[int] = None
    sh_points: Optional[int] = None
    ev_goals: Optional[int] = None
    ev_points: Optional[int] = None
    game_winning_goals: Optional[int] = None
    ot_goals: Optional[int] = None
    shots: Optional[int] = None
    shooting_pct: Optional[float] = None
    toi_per_game: Optional[float] = None
    faceoff_win_pct: Optional[float] = None
    points_per_game: Optional[float] = None
    shoots_catches: Optional[str] = None

class GoalieSeasonStats(BaseModel):
    player_id: int
    season_id: int
    team_abbrev: Optional[str] = None
    full_name: Optional[str] = None
    games_played: Optional[int] = None
    games_started: Optional[int] = None
    wins: Optional[int] = None
    losses: Optional[int] = None
    ot_losses: Optional[int] = None
    goals_against: Optional[int] = None
    goals_against_average: Optional[float] = None
    shots_against: Optional[int] = None
    saves: Optional[int] = None
    save_pct: Optional[float] = None
    shutouts: Optional[int] = None
    goals: Optional[int] = None
    assists: Optional[int] = None
    points: Optional[int] = None
    penalty_minutes: Optional[int] = None
    toi: Optional[int] = None
    shoots_catches: Optional[str] = None

class SkaterGameStats(BaseModel):
    player_id: int
    game_id: int
    team_abbrev: Optional[str] = None
    home_road: Optional[str] = None
    game_date: Optional[str] = None
    opponent_abbrev: Optional[str] = None
    goals: Optional[int] = None
    assists: Optional[int] = None
    points: Optional[int] = None
    plus_minus: Optional[int] = None
    penalty_minutes: Optional[int] = None
    power_play_goals: Optional[int] = None
    pp_points: Optional[int] = None
    sh_goals: Optional[int] = None
    sh_points: Optional[int] = None
    game_winning_goals: Optional[int] = None
    ot_goals: Optional[int] = None
    shots: Optional[int] = None
    shifts: Optional[int] = None
    toi: Optional[str] = None

class GoalieGameStats(BaseModel):
    player_id: int
    game_id: int
    team_abbrev: Optional[str] = None
    home_road: Optional[str] = None
    game_date: Optional[str] = None
    opponent_abbrev: Optional[str] = None
    goals_against: Optional[int] = None
    saves: Optional[int] = None
    save_pct: Optional[float] = None
    shots_against: Optional[int] = None
    decision: Optional[str] = None
    shutouts: Optional[int] = None
    games_started: Optional[int] = None
    penalty_minutes: Optional[int] = None
    toi: Optional[str] = None

# ---------------------
# Transform Functions
# ---------------------

def transform_team_stats(raw_data):
    transformed = []
    for item in raw_data['data']:
        team_stats = TeamStats(
            team_id=item['teamId'],
            season_id=item['seasonId'],
            games_played=item['gamesPlayed'],
            wins=item['wins'],
            losses=item['losses'],
            ot_losses=item['otLosses'],
            points=item['points'],
            goals_for=item['goalsFor'],
            goals_against=item['goalsAgainst'],
            goals_for_per_game=item['goalsForPerGame'],
            goals_against_per_game=item['goalsAgainstPerGame'],
            shots_for_per_game=item['shotsForPerGame'],
            shots_against_per_game=item['shotsAgainstPerGame'],
            power_play_pct=item['powerPlayPct'],
            penalty_kill_pct=item['penaltyKillPct'],
            faceoff_win_pct=item['faceoffWinPct'],
            team_full_name=item['teamFullName']
        )
        transformed.append(team_stats.model_dump())
    return transformed


def transform_seasons(*season_ids):
    normalized = sorted({int(season_id) for season_id in season_ids if season_id})
    if not normalized:
        return []

    current_season_id = max(normalized)
    transformed = []
    for current in normalized:
        season = SeasonDimension(
            season_id=current,
            season_label=season_label(current),
            is_current=current == current_season_id,
        )
        transformed.append(season.model_dump())
    return transformed

def transform_players_dimension(raw):
    rows = []
    for p in raw:
        rows.append({
            "player_id": p["playerId"],
            "first_name": p["firstName"]["default"],
            "last_name": p["lastName"]["default"],
            "birth_date": p.get("birthDate"),
            "birth_city": p.get("birthCity", {}).get("default"),
            "birth_country": p.get("birthCountry"),
            "height_cm": p.get("heightInCentimeters"),
            "weight_kg": p.get("weightInKilograms"),
            "shoots_catches": p.get("shootsCatches"),
            "position": p.get("position"),
            "headshot": p.get("headshot"),
            "hero_image": p.get("heroImage"),
            "player_slug": p.get("playerSlug"),
            "draft_year": p.get("draftDetails", {}).get("year"),
            "draft_team_abbrev": p.get("draftDetails", {}).get("teamAbbrev"),
            "draft_round": p.get("draftDetails", {}).get("round"),
            "draft_overall_pick": p.get("draftDetails", {}).get("overallPick"),
        })
    return rows

def transform_skater_season_stats(raw_data):
    transformed = []
    for item in raw_data['data']:
        stats = SkaterSeasonStats(
            player_id=item['playerId'],
            season_id=item['seasonId'],
            team_abbrev=item.get('teamAbbrevs'),
            full_name=item.get('skaterFullName'),
            position_code=item.get('positionCode'),
            games_played=item.get('gamesPlayed'),
            goals=item.get('goals'),
            assists=item.get('assists'),
            points=item.get('points'),
            plus_minus=item.get('plusMinus'),
            penalty_minutes=item.get('penaltyMinutes'),
            power_play_goals=item.get('ppGoals'),
            pp_points=item.get('ppPoints'),
            sh_goals=item.get('shGoals'),
            sh_points=item.get('shPoints'),
            ev_goals=item.get('evGoals'),
            ev_points=item.get('evPoints'),
            game_winning_goals=item.get('gameWinningGoals'),
            ot_goals=item.get('otGoals'),
            shots=item.get('shots'),
            shooting_pct=item.get('shootingPct'),
            toi_per_game=item.get('timeOnIcePerGame'),
            faceoff_win_pct=item.get('faceoffWinPct'),
            points_per_game=item.get('pointsPerGame'),
            shoots_catches=item.get('shootsCatches'),
        )
        transformed.append(stats.model_dump())
    return transformed

def transform_goalie_season_stats(raw_data):
    transformed = []
    for item in raw_data['data']:
        stats = GoalieSeasonStats(
            player_id=item['playerId'],
            season_id=item['seasonId'],
            team_abbrev=item.get('teamAbbrevs'),
            full_name=item.get('goalieFullName'),
            games_played=item.get('gamesPlayed'),
            games_started=item.get('gamesStarted'),
            wins=item.get('wins'),
            losses=item.get('losses'),
            ot_losses=item.get('otLosses'),
            goals_against=item.get('goalsAgainst'),
            goals_against_average=item.get('goalsAgainstAverage'),
            shots_against=item.get('shotsAgainst'),
            saves=item.get('saves'),
            save_pct=item.get('savePct'),
            shutouts=item.get('shutouts'),
            goals=item.get('goals'),
            assists=item.get('assists'),
            points=item.get('points'),
            penalty_minutes=item.get('penaltyMinutes'),
            toi=item.get('timeOnIce'),
            shoots_catches=item.get('shootsCatches'),
        )
        transformed.append(stats.model_dump())
    return transformed

def _extract_default(value):
    """Extract string from NHL API's {"default": "value"} wrapper."""
    if isinstance(value, dict):
        return value.get("default")
    return value

def transform_skater_game_logs(player_id, game_log):
    transformed = []
    for game in game_log:
        stats = SkaterGameStats(
            player_id=player_id,
            game_id=game['gameId'],
            team_abbrev=_extract_default(game.get('teamAbbrev')),
            home_road=game.get('homeRoadFlag'),
            game_date=game.get('gameDate'),
            opponent_abbrev=_extract_default(game.get('opponentAbbrev')),
            goals=game.get('goals'),
            assists=game.get('assists'),
            points=game.get('points'),
            plus_minus=game.get('plusMinus'),
            penalty_minutes=game.get('pim'),
            power_play_goals=game.get('powerPlayGoals'),
            pp_points=game.get('powerPlayPoints'),
            sh_goals=game.get('shorthandedGoals'),
            sh_points=game.get('shorthandedPoints'),
            game_winning_goals=game.get('gameWinningGoals'),
            ot_goals=game.get('otGoals'),
            shots=game.get('shots'),
            shifts=game.get('shifts'),
            toi=game.get('toi'),
        )
        transformed.append(stats.model_dump())
    return transformed

def transform_goalie_game_logs(player_id, game_log):
    transformed = []
    for game in game_log:
        stats = GoalieGameStats(
            player_id=player_id,
            game_id=game['gameId'],
            team_abbrev=_extract_default(game.get('teamAbbrev')),
            home_road=game.get('homeRoadFlag'),
            game_date=game.get('gameDate'),
            opponent_abbrev=_extract_default(game.get('opponentAbbrev')),
            goals_against=game.get('goalsAgainst'),
            saves=None,  # Not in game log API; computed from shotsAgainst - goalsAgainst
            save_pct=game.get('savePctg'),
            shots_against=game.get('shotsAgainst'),
            decision=game.get('decision'),
            shutouts=game.get('shutouts'),
            games_started=game.get('gamesStarted'),
            penalty_minutes=game.get('pim'),
            toi=game.get('toi'),
        )
        # Compute saves if we have the data
        if game.get('shotsAgainst') is not None and game.get('goalsAgainst') is not None:
            stats.saves = game['shotsAgainst'] - game['goalsAgainst']
        transformed.append(stats.model_dump())
    return transformed

# ---------------------
# Upload Functions
# ---------------------

def upload_teams(cleaned):
    if not cleaned:
        print("No team data to upload")
        return
    supabase.table("team_stats").upsert(
        cleaned,
        on_conflict="team_id, season_id"
    ).execute()
    print(f"Team stats uploaded: {len(cleaned)} rows")


def upload_seasons(cleaned):
    if not cleaned:
        print("No season data to upload")
        return
    current_season_id = next(
        (row["season_id"] for row in cleaned if row.get("is_current")),
        None,
    )
    if current_season_id is not None:
        supabase.table("seasons").update({"is_current": False}).neq(
            "season_id", current_season_id
        ).execute()
    supabase.table("seasons").upsert(
        cleaned,
        on_conflict="season_id"
    ).execute()
    print(f"Season data uploaded: {len(cleaned)} rows")

def upload_players(cleaned):
    if not cleaned:
        print("No player data to upload")
        return
    supabase.table("players").upsert(
        cleaned,
        on_conflict="player_id"
    ).execute()
    print(f"Player data uploaded: {len(cleaned)} rows")

def upload_skater_season_stats(cleaned):
    if not cleaned:
        print("No skater season stats to upload")
        return
    supabase.table("player_season_stats").upsert(
        cleaned,
        on_conflict="player_id, season_id"
    ).execute()
    print(f"Skater season stats uploaded: {len(cleaned)} rows")

def upload_goalie_season_stats(cleaned):
    if not cleaned:
        print("No goalie season stats to upload")
        return
    supabase.table("goalie_season_stats").upsert(
        cleaned,
        on_conflict="player_id, season_id"
    ).execute()
    print(f"Goalie season stats uploaded: {len(cleaned)} rows")

def _upload_in_batches(table, cleaned, conflict_cols, batch_size=500):
    if not cleaned:
        print(f"No data to upload to {table}")
        return
    total = 0
    for i in range(0, len(cleaned), batch_size):
        batch = cleaned[i:i + batch_size]
        supabase.table(table).upsert(
            batch,
            on_conflict=conflict_cols
        ).execute()
        total += len(batch)
    print(f"{table} uploaded: {total} rows")

def upload_skater_game_stats(cleaned):
    _upload_in_batches("player_game_stats", cleaned, "player_id, game_id")

def upload_goalie_game_stats(cleaned):
    _upload_in_batches("goalie_game_stats", cleaned, "player_id, game_id")

# ---------------------
# Main Pipeline
# ---------------------

def backfill_season(season_id):
    """Refresh one past season's skater and goalie totals without touching which season is current."""
    upload_skater_season_stats(transform_skater_season_stats(scrape_skater_stats(season_id)))
    upload_goalie_season_stats(transform_goalie_season_stats(scrape_goalie_stats(season_id)))


def run_pipeline():
    validate_supabase_schema()

    # 1. Scrape and transform team stats
    print("=== Scraping team stats ===")
    raw_teams = scrape_teams()
    transformed_teams = transform_team_stats(raw_teams)

    # 2. Scrape and transform skater season stats (bulk — 1 API call)
    print("\n=== Scraping skater season stats ===")
    raw_skaters = scrape_skater_stats()
    transformed_skaters = transform_skater_season_stats(raw_skaters)

    # 3. Scrape and transform goalie season stats (bulk — 1 API call)
    print("\n=== Scraping goalie season stats ===")
    raw_goalies = scrape_goalie_stats()
    transformed_goalies = transform_goalie_season_stats(raw_goalies)

    # 4. Upsert season dimension rows before writing season-scoped facts.
    season_rows = transform_seasons(
        *(row["season_id"] for row in transformed_teams),
        *(row["season_id"] for row in transformed_skaters),
        *(row["season_id"] for row in transformed_goalies),
    )
    upload_seasons(season_rows)

    # 5. Upload season-scoped facts after the season dimension is available.
    upload_teams(transformed_teams)
    upload_skater_season_stats(transformed_skaters)
    upload_goalie_season_stats(transformed_goalies)

    # 6. Player dimension data
    print("\n=== Scraping player dimension data ===")
    raw_players = scrape_players(
        extra_ids=[row["player_id"] for row in transformed_skaters + transformed_goalies]
    )
    transformed_players = transform_players_dimension(raw_players)
    upload_players(transformed_players)

    # 7. Collect all player IDs from bulk stats, then scrape game logs
    skater_ids = [s['player_id'] for s in transformed_skaters]
    goalie_ids = [g['player_id'] for g in transformed_goalies]

    all_player_ids = skater_ids + goalie_ids
    print(f"\n=== Scraping game logs for {len(all_player_ids)} players ===")
    all_game_logs = scrape_all_game_logs(all_player_ids)

    # 8. Transform and upload skater game stats
    print("\n=== Processing skater game stats ===")
    all_skater_games = []
    for pid in skater_ids:
        logs = all_game_logs.get(pid, [])
        if logs:
            all_skater_games.extend(transform_skater_game_logs(pid, logs))
    upload_skater_game_stats(all_skater_games)

    # 9. Transform and upload goalie game stats
    print("\n=== Processing goalie game stats ===")
    all_goalie_games = []
    for pid in goalie_ids:
        logs = all_game_logs.get(pid, [])
        if logs:
            all_goalie_games.extend(transform_goalie_game_logs(pid, logs))
    upload_goalie_game_stats(all_goalie_games)

    print("\n=== Pipeline complete ===")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--backfill-season", help="Past season id to refresh, e.g. 20252026")
    args = parser.parse_args()
    if args.backfill_season:
        validate_supabase_schema()
        backfill_season(args.backfill_season)
    else:
        run_pipeline()
