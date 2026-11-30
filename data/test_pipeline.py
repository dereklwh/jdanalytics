import os
from unittest import mock

os.environ.setdefault("SUPABASE_URL", "http://localhost")
os.environ.setdefault("SUPABASE_KEY", "test")

with mock.patch("supabase.create_client"):
    import pipeline


def test_backfill_season_refreshes_totals_without_changing_current_season():
    with (
        mock.patch.object(pipeline, "scrape_skater_stats", return_value={"data": []}) as skaters,
        mock.patch.object(pipeline, "scrape_goalie_stats", return_value={"data": []}) as goalies,
        mock.patch.object(pipeline, "upload_skater_season_stats") as up_skaters,
        mock.patch.object(pipeline, "upload_goalie_season_stats") as up_goalies,
        mock.patch.object(pipeline, "upload_seasons") as up_seasons,
    ):
        pipeline.backfill_season("20252026")

    skaters.assert_called_once_with("20252026")
    goalies.assert_called_once_with("20252026")
    up_skaters.assert_called_once()
    up_goalies.assert_called_once()
    up_seasons.assert_not_called()


if __name__ == "__main__":
    test_backfill_season_refreshes_totals_without_changing_current_season()
    print("ok")
