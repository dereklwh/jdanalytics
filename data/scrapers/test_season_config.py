from datetime import date

from scrapers.season_config import current_season_id


def test_current_season_rolls_over_in_september():
    assert current_season_id(date(2026, 11, 29)) == "20262027"
    assert current_season_id(date(2027, 4, 10)) == "20262027"
    assert current_season_id(date(2027, 8, 31)) == "20262027"
    assert current_season_id(date(2027, 9, 1)) == "20272028"
