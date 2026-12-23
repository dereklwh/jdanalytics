import io
from unittest.mock import patch

from PIL import Image

from api import og_image


def test_generate_player_card_renders_1200x630_png():
    player = {"id": 1, "firstName": "Connor", "lastName": "McDavid", "position": "C", "teamAbbr": "EDM", "headshot": "x.png"}
    season = {"games_played": 80, "points": 130, "goals": 50, "assists": 80, "season_id": "20242025"}
    league = [{"player_id": i, "goals": i, "assists": i} for i in range(1, 20)]
    with patch.object(og_image, "_fetch_image", return_value=None):
        png = og_image.generate_player_card(player, season, "skater", league)
    img = Image.open(io.BytesIO(png))
    assert img.format == "PNG"
    assert img.size == (1200, 630)


def test_unknown_stats_get_no_bar_and_no_place_in_the_ranking():
    league = [{"player_id": 1, "pp_points": 0, "goals": 5}, {"player_id": 2, "pp_points": 4, "goals": 1},
              {"player_id": 3, "pp_points": None, "goals": 2}]
    # A real zero is ranked; player 3's unknown isn't counted among the others.
    assert og_image._compute_percentiles(1, league, False) == {"goals": 100, "pp_points": 0}
    assert og_image._compute_percentiles(2, league, False) == {"goals": 0, "pp_points": 100}
    assert og_image._compute_percentiles(3, league, False) == {"goals": 50}

    og_image._cache.clear()
    with patch.object(og_image, "_fetch_image", return_value=None):
        # A goalie with no shots faced has no save percentage to print.
        png = og_image.generate_player_card(
            {"id": 9}, {"games_played": 1, "wins": 0, "save_pct": None, "goals_against_average": None},
            "goalie", [])
    assert Image.open(io.BytesIO(png)).size == (1200, 630)
    assert [og_image._shown(v) for v in (None, 0)] == ["-", "0"]
