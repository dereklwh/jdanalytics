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
