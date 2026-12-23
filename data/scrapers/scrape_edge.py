from scrapers.nhl_api import FRESH_SECONDS, fetch_many, get_optional


def scrape_skater_edge(player_ids, season_id, final=False) -> dict:
    """{player_id: (detail, zone_time)}; None where EDGE has nothing for the player."""
    def fetch(player_id):
        detail, zone = (
            get_optional(f"edge/{report}/{player_id}/{season_id}/2", final=final, fresh=FRESH_SECONDS)
            for report in ("skater-detail", "skater-zone-time")
        )
        return detail, zone

    return fetch_many(player_ids, fetch, label="EDGE")
