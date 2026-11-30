import json
from pathlib import Path

try:
    from scrapers.season_config import DEFAULT_SEASON_ID
    from scrapers.nhl_stats import fetch_season_summary
except ImportError:
    from season_config import DEFAULT_SEASON_ID
    from nhl_stats import fetch_season_summary

RAW_DIR = Path(__file__).parent.parent / "raw"
RAW_DIR.mkdir(exist_ok=True)

def scrape_skater_stats(season_id=DEFAULT_SEASON_ID):
    data = fetch_season_summary("skater", season_id)

    with open(RAW_DIR / "skater_stats.json", "w") as f:
        json.dump(data, f, indent=4)
    print(f"Skater stats scraped: {len(data.get('data', []))} records")

    return data

if __name__ == "__main__":
    scrape_skater_stats()
