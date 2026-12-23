from datetime import date, timedelta

from scrapers.nhl_api import FRESH_SECONDS, fetch_many, get_json

REGULAR_SEASON = 2
FINISHED = {"OFF", "FINAL"}


def scrape_schedule(season_id, fresh=0) -> list[dict]:
    """Every regular-season game of a season, once each, in date order."""
    past = _is_past_season(season_id)
    first = get_json(f"schedule/{str(season_id)[:4]}-10-01", final=past, fresh=fresh)
    end = first["regularSeasonEndDate"]
    day = date.fromisoformat(first["regularSeasonStartDate"])
    games = {}
    while day.isoformat() <= end:
        week = get_json(f"schedule/{day.isoformat()}", final=past, fresh=fresh)
        for game_day in week["gameWeek"]:
            for game in game_day["games"]:
                if game["gameType"] == REGULAR_SEASON and str(game["season"]) == str(season_id):
                    games[game["id"]] = {**game, "gameDate": game_day["date"]}
        day += timedelta(days=7)
    return sorted(games.values(), key=lambda g: (g["gameDate"], g["id"]))


def _is_past_season(season_id) -> bool:
    return date.today() > date(int(str(season_id)[4:]), 8, 31)


def is_finished(game) -> bool:
    return game["gameState"] in FINISHED


def scrape_play_by_play(game_ids) -> dict:
    """{game_id: play-by-play}. Cached once the NHL marks the game official (OFF)."""
    def fetch(game_id):
        return get_json(f"gamecenter/{game_id}/play-by-play", final=lambda data: data["gameState"] == "OFF")

    return fetch_many(game_ids, fetch, label="play-by-play")


def scrape_team_game_stats(games) -> dict:
    """{game_id: {category: {"away": value, "home": value}}} from each game's team comparison."""
    official = {game["id"]: game["gameState"] == "OFF" for game in games}

    def fetch(game_id):
        rail = get_json(f"gamecenter/{game_id}/right-rail", final=official[game_id])
        return {
            row["category"]: {"away": row["awayValue"], "home": row["homeValue"]}
            for row in rail.get("teamGameStats", [])
        }

    return fetch_many(official, fetch, label="team game stats")


def scrape_week(day: str) -> dict:
    return get_json(f"schedule/{day}", fresh=FRESH_SECONDS)
