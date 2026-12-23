from scrapers.nhl_api import FRESH_SECONDS, fetch_many, get_optional


def scrape_game_logs(player_ids, season_id, final=False, fresh=FRESH_SECONDS) -> dict:
    """{player_id: [regular-season games]}."""
    def fetch(player_id):
        data = get_optional(f"player/{player_id}/game-log/{season_id}/2", final=final, fresh=fresh)
        return data.get("gameLog", []) if data else []

    return fetch_many(player_ids, fetch, label="game logs")
