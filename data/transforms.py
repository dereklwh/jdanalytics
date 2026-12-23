"""NHL payloads -> rows of the existing tables, validated."""
from typing import Optional

from pydantic import BaseModel

from scrapers.nhl_api import text
from scrapers.season_config import season_label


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
    goals_for_per_game: Optional[float] = None
    goals_against_per_game: Optional[float] = None
    shots_for_per_game: Optional[float] = None
    shots_against_per_game: Optional[float] = None
    power_play_pct: Optional[float] = None
    penalty_kill_pct: Optional[float] = None
    faceoff_win_pct: Optional[float] = None
    team_full_name: str


class SkaterSeasonStats(BaseModel):
    player_id: int
    season_id: int
    team_abbrev: str
    full_name: str
    position_code: str
    games_played: int
    goals: int
    assists: int
    points: int
    plus_minus: int
    penalty_minutes: int
    power_play_goals: int
    pp_points: Optional[int] = None
    sh_goals: int
    sh_points: Optional[int] = None
    ev_goals: int
    ev_points: Optional[int] = None
    game_winning_goals: int
    ot_goals: int
    shots: int
    shooting_pct: Optional[float] = None
    toi_per_game: Optional[float] = None
    faceoff_win_pct: Optional[float] = None
    points_per_game: Optional[float] = None
    shoots_catches: Optional[str] = None


class GoalieSeasonStats(BaseModel):
    player_id: int
    season_id: int
    team_abbrev: str
    full_name: str
    games_played: int
    games_started: int
    wins: int
    losses: int
    ot_losses: int
    goals_against: int
    goals_against_average: Optional[float] = None
    shots_against: int
    saves: int
    save_pct: Optional[float] = None
    shutouts: int
    goals: int
    assists: int
    points: int
    penalty_minutes: int
    toi: int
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


TEAM_ABBREVS = {
    "Anaheim Ducks": "ANA", "Arizona Coyotes": "ARI", "Atlanta Thrashers": "ATL", "Boston Bruins": "BOS",
    "Buffalo Sabres": "BUF", "Calgary Flames": "CGY", "Carolina Hurricanes": "CAR", "Chicago Blackhawks": "CHI",
    "Colorado Avalanche": "COL", "Columbus Blue Jackets": "CBJ", "Dallas Stars": "DAL", "Detroit Red Wings": "DET",
    "Edmonton Oilers": "EDM", "Florida Panthers": "FLA", "Los Angeles Kings": "LAK", "Minnesota Wild": "MIN",
    "Montréal Canadiens": "MTL", "Nashville Predators": "NSH", "New Jersey Devils": "NJD",
    "New York Islanders": "NYI", "New York Rangers": "NYR", "Ottawa Senators": "OTT", "Philadelphia Flyers": "PHI",
    "Phoenix Coyotes": "PHX", "Pittsburgh Penguins": "PIT", "San Jose Sharks": "SJS", "Seattle Kraken": "SEA",
    "St. Louis Blues": "STL", "Tampa Bay Lightning": "TBL", "Toronto Maple Leafs": "TOR", "Utah Hockey Club": "UTA",
    "Utah Mammoth": "UTA", "Vancouver Canucks": "VAN", "Vegas Golden Knights": "VGK",
    "Washington Capitals": "WSH", "Winnipeg Jets": "WPG",
}


def nhl_seasons(profile: dict) -> list[dict]:
    """The player landing page's NHL regular-season stints, oldest first."""
    rows = [
        row for row in profile.get("seasonTotals", [])
        if row["leagueAbbrev"] == "NHL" and row["gameTypeId"] == 2
    ]
    return sorted(rows, key=lambda row: (row["season"], row.get("sequence", 0)))


CAREER_TOTALS = {  # players.career.totals key: the NHL's name for it
    "games_played": "gamesPlayed", "goals": "goals", "assists": "assists", "points": "points",
    "plus_minus": "plusMinus", "shots": "shots", "wins": "wins", "losses": "losses", "ot_losses": "otLosses",
    "save_pct": "savePctg", "goals_against_average": "goalsAgainstAvg", "shutouts": "shutouts",
}


def career(profile: dict) -> dict:
    """True NHL career for players.career; stats the NHL doesn't report stay null."""
    totals = profile.get("careerTotals", {}).get("regularSeason")
    seasons = []
    for row in nhl_seasons(profile):
        name = text(row["teamName"])
        seasons.append({
            "season_id": row["season"],
            "team": TEAM_ABBREVS.get(name, name),
            "games_played": row.get("gamesPlayed"),
            "goals": row.get("goals"),
            "assists": row.get("assists"),
            "points": row.get("points"),
            "plus_minus": row.get("plusMinus"),
            "shots": row.get("shots"),
            "wins": row.get("wins"),
            "losses": row.get("losses"),
            "ot_losses": row.get("otLosses"),
            "save_pct": row.get("savePctg"),
            "goals_against_average": row.get("goalsAgainstAvg"),
            "shutouts": row.get("shutouts"),
        })
    return {
        "totals": None if totals is None else {key: totals.get(source) for key, source in CAREER_TOTALS.items()},
        "seasons": seasons,
    }


def ratio(top, bottom, digits=6):
    return round(top / bottom, digits) if bottom else None


def season_row(season_id: int, current_season_id: int) -> dict:
    return {
        "season_id": season_id,
        "season_label": season_label(season_id),
        "is_current": season_id == current_season_id,
    }


def player_row(profile: dict) -> dict:
    draft = profile.get("draftDetails", {})
    return {
        "player_id": profile["playerId"],
        "first_name": text(profile["firstName"]),
        "last_name": text(profile["lastName"]),
        "birth_date": profile.get("birthDate"),
        "birth_city": text(profile.get("birthCity")),
        "birth_country": profile.get("birthCountry"),
        "height_cm": profile.get("heightInCentimeters"),
        "weight_kg": profile.get("weightInKilograms"),
        "shoots_catches": profile.get("shootsCatches"),
        "position": profile.get("position"),
        "headshot": profile.get("headshot"),
        "hero_image": profile.get("heroImage"),
        "player_slug": profile.get("playerSlug"),
        "draft_year": draft.get("year"),
        "draft_team_abbrev": draft.get("teamAbbrev"),
        "draft_round": draft.get("round"),
        "draft_overall_pick": draft.get("overallPick"),
        "career": career(profile),
    }


def skater_game_row(player_id: int, game: dict) -> dict:
    return SkaterGameStats(
        player_id=player_id,
        game_id=game["gameId"],
        team_abbrev=text(game.get("teamAbbrev")),
        home_road=game.get("homeRoadFlag"),
        game_date=game.get("gameDate"),
        opponent_abbrev=text(game.get("opponentAbbrev")),
        goals=game.get("goals"),
        assists=game.get("assists"),
        points=game.get("points"),
        plus_minus=game.get("plusMinus"),
        penalty_minutes=game.get("pim"),
        power_play_goals=game.get("powerPlayGoals"),
        pp_points=game.get("powerPlayPoints"),
        sh_goals=game.get("shorthandedGoals"),
        sh_points=game.get("shorthandedPoints"),
        game_winning_goals=game.get("gameWinningGoals"),
        ot_goals=game.get("otGoals"),
        shots=game.get("shots"),
        shifts=game.get("shifts"),
        toi=game.get("toi"),
    ).model_dump()


def goalie_game_row(player_id: int, game: dict) -> dict:
    shots, against = game.get("shotsAgainst"), game.get("goalsAgainst")
    return GoalieGameStats(
        player_id=player_id,
        game_id=game["gameId"],
        team_abbrev=text(game.get("teamAbbrev")),
        home_road=game.get("homeRoadFlag"),
        game_date=game.get("gameDate"),
        opponent_abbrev=text(game.get("opponentAbbrev")),
        goals_against=against,
        saves=None if shots is None or against is None else shots - against,
        save_pct=game.get("savePctg"),
        shots_against=shots,
        decision=game.get("decision"),
        shutouts=game.get("shutouts"),
        games_started=game.get("gamesStarted"),
        penalty_minutes=game.get("pim"),
        toi=game.get("toi"),
    ).model_dump()


def _combined(stints: list[tuple[str, dict]]) -> tuple:
    """(team label oldest first, summing function, latest stint)."""
    def total(key):
        return sum(row.get(key) or 0 for _, row in stints)

    return ",".join(team for team, _ in stints), total, stints[-1][1]


def skater_season_row(player_id, season_id, stints, games, faceoffs, shoots) -> dict:
    """stints: [(team, club-stats row)] oldest first; games: this player's player_game_stats rows;
    faceoffs: (wins, taken) counted from play-by-play, only needed to combine a traded player's stints."""
    teams, total, row = _combined(stints)
    gp, goals, points, shots = total("gamesPlayed"), total("goals"), total("points"), total("shots")
    pp_goals, sh_goals = total("powerPlayGoals"), total("shorthandedGoals")
    pp_points = sh_points = ev_points = None
    if len(games) >= gp or not points:  # a short game log can't say how the points were scored
        pp_points = sum(g["pp_points"] or 0 for g in games)
        sh_points = sum(g["sh_points"] or 0 for g in games)
        ev_points = points - pp_points - sh_points
    faceoff_pct = row.get("faceoffWinPctg")
    if len(stints) > 1:
        faceoff_pct = ratio(*faceoffs)
    elif not faceoffs[1] and not faceoff_pct:
        faceoff_pct = None
    return SkaterSeasonStats(
        player_id=player_id,
        season_id=season_id,
        team_abbrev=teams,
        full_name=f"{text(row['firstName'])} {text(row['lastName'])}",
        position_code=row["positionCode"],
        games_played=gp,
        goals=goals,
        assists=total("assists"),
        points=points,
        plus_minus=total("plusMinus"),
        penalty_minutes=total("penaltyMinutes"),
        power_play_goals=pp_goals,
        pp_points=pp_points,
        sh_goals=sh_goals,
        sh_points=sh_points,
        ev_goals=goals - pp_goals - sh_goals,
        ev_points=ev_points,
        game_winning_goals=total("gameWinningGoals"),
        ot_goals=total("overtimeGoals"),
        shots=shots,
        shooting_pct=ratio(goals, shots, 5),
        toi_per_game=ratio(sum((r.get("avgTimeOnIcePerGame") or 0) * r["gamesPlayed"] for _, r in stints), gp, 4),
        faceoff_win_pct=faceoff_pct,
        points_per_game=ratio(points, gp, 5),
        shoots_catches=shoots,
    ).model_dump()


def goalie_season_row(player_id, season_id, stints, shoots) -> dict:
    teams, total, row = _combined(stints)
    against, shots, saves, toi = total("goalsAgainst"), total("shotsAgainst"), total("saves"), total("timeOnIce")
    return GoalieSeasonStats(
        player_id=player_id,
        season_id=season_id,
        team_abbrev=teams,
        full_name=f"{text(row['firstName'])} {text(row['lastName'])}",
        games_played=total("gamesPlayed"),
        games_started=total("gamesStarted"),
        wins=total("wins"),
        losses=total("losses"),
        ot_losses=total("overtimeLosses"),
        goals_against=against,
        goals_against_average=ratio(against * 3600, toi, 5),
        shots_against=shots,
        saves=saves,
        save_pct=ratio(saves, shots, 4),
        shutouts=total("shutouts"),
        goals=total("goals"),
        assists=total("assists"),
        points=total("points"),
        penalty_minutes=total("penaltyMinutes"),
        toi=toi,
        shoots_catches=shoots,
    ).model_dump()


def team_stats_row(standing: dict, team_id: int, games: list[dict]) -> dict:
    """standing from the NHL; games are this season's games rows, for shots and special teams."""
    abbrev, gp = text(standing["teamAbbrev"]), standing["gamesPlayed"]
    own, opp, played = {}, {}, 0
    for game in games:
        for side, other in (("home", "away"), ("away", "home")):
            if game[f"{side}_abbrev"] != abbrev or game[f"{side}_stats"] is None:
                continue
            played += 1
            for totals, stats in ((own, game[f"{side}_stats"]), (opp, game[f"{other}_stats"])):
                for key, value in stats.items():
                    totals[key] = totals.get(key, 0) + value
    pk_allowed = ratio(opp.get("pp_goals", 0), opp.get("pp_opps"))
    # The standings count a shootout win as a goal; the team totals this table has always held don't.
    goals_for = standing["goalFor"] - standing["shootoutWins"]
    goals_against = standing["goalAgainst"] - standing["shootoutLosses"]
    return TeamStats(
        team_id=team_id,
        season_id=standing["seasonId"],
        games_played=gp,
        wins=standing["wins"],
        losses=standing["losses"],
        ot_losses=standing["otLosses"],
        points=standing["points"],
        goals_for=goals_for,
        goals_against=goals_against,
        goals_for_per_game=ratio(goals_for, gp, 5),
        goals_against_per_game=ratio(goals_against, gp, 5),
        shots_for_per_game=ratio(own.get("sog", 0), played, 5),
        shots_against_per_game=ratio(opp.get("sog", 0), played, 5),
        power_play_pct=ratio(own.get("pp_goals", 0), own.get("pp_opps")),
        penalty_kill_pct=None if pk_allowed is None else round(1 - pk_allowed, 6),
        faceoff_win_pct=ratio(own.get("faceoff_wins", 0), own.get("faceoffs")),
        team_full_name=text(standing["teamName"]),
    ).model_dump()
