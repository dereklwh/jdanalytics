import json

import requests

PAGE_SIZE = 100  # the stats API caps every page at 100 rows and ignores limit=-1
SORT = json.dumps([{"property": "playerId", "direction": "ASC"}])


def fetch_season_summary(report, season_id, game_type_id=2):
    """Fetch every row of a skater/goalie summary report, paging in a stable order."""
    url = f"https://api.nhle.com/stats/rest/en/{report}/summary"
    cayenne = f"seasonId={season_id} and gameTypeId={game_type_id}"
    rows, total = [], None
    while total is None or len(rows) < total:
        response = requests.get(
            url,
            params={"cayenneExp": cayenne, "start": len(rows), "limit": PAGE_SIZE, "sort": SORT},
            timeout=30,
        )
        response.raise_for_status()
        payload = response.json()
        page = payload.get("data", [])
        total = payload.get("total", 0)
        if not page:
            break
        rows.extend(page)
    return {"data": rows, "total": total}
