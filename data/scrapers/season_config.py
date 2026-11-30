import os
from datetime import date


def current_season_id(today: date | None = None) -> str:
    """NHL seasons span two years and start in the fall; before September it's still last season."""
    today = today or date.today()
    start = today.year if today.month >= 9 else today.year - 1
    return f"{start}{start + 1}"


DEFAULT_SEASON_ID = os.getenv("NHL_SEASON_ID") or current_season_id()


def season_label(season_id: int | str) -> str:
    text = str(season_id)
    if len(text) != 8 or not text.isdigit():
        return text
    return f"{text[:4]}-{text[4:]}"
