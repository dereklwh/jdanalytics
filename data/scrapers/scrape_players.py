from scrapers.nhl_api import FRESH_SECONDS, fetch_many, get_json, get_optional


def scrape_roster_ids(team_abbrevs) -> list[int]:
    def fetch(team):
        return get_json(f"roster/{team}/current", fresh=FRESH_SECONDS)

    rosters = fetch_many(team_abbrevs, fetch).values()
    return [
        player["id"]
        for roster in rosters
        for group in ("forwards", "defensemen", "goalies")
        for player in roster[group]
    ]


def scrape_profiles(player_ids, fresh=FRESH_SECONDS) -> list[dict]:
    """Bio pages; ids the NHL no longer serves are dropped."""
    def fetch(player_id):
        return get_optional(f"player/{player_id}/landing", fresh=fresh)

    return [p for p in fetch_many(player_ids, fetch, label="player profiles").values() if p]
