from scrapers.nhl_api import get_json, get_optional


def scrape_standings(season_id, season_end=None) -> list[dict]:
    """Standings rows for a season: live for the current one, as of its last day once over."""
    if season_end:
        rows = get_json(f"standings/{season_end}", final=True)["standings"]
    else:
        rows = get_json("standings/now")["standings"]
    rows = [row for row in rows if str(row["seasonId"]) == str(season_id)]
    if not rows:
        raise RuntimeError(f"NHL standings returned nothing for {season_id}")
    return rows


def scrape_club_stats(season_id, team_abbrevs, final=False) -> dict:
    """{team: {"skaters": [...], "goalies": [...]}} regular-season totals; empty where the NHL has none."""
    return {
        team: get_optional(f"club-stats/{team}/{season_id}/2", final=final) or {"skaters": [], "goalies": []}
        for team in team_abbrevs
    }
