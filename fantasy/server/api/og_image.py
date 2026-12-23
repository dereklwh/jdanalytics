"""Generate OG trading-card images for player share previews."""

import io
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from PIL import Image, ImageDraw, ImageFont

# Standard OG image dimensions
WIDTH, HEIGHT = 1200, 630

# Team colors (mirrors client teamColors.js)
TEAM_COLORS: Dict[str, Tuple[str, str]] = {
    "ANA": ("#F47A38", "#B9975B"), "BOS": ("#FFB81C", "#000000"),
    "BUF": ("#002654", "#FCB514"), "CAR": ("#CC0000", "#000000"),
    "CBJ": ("#002654", "#CE1126"), "CGY": ("#D2001C", "#FAAF19"),
    "CHI": ("#CF0A2C", "#000000"), "COL": ("#6F263D", "#236192"),
    "DAL": ("#006847", "#8F8F8C"), "DET": ("#CE1126", "#FFFFFF"),
    "EDM": ("#041E42", "#FF4C00"), "FLA": ("#041E42", "#C8102E"),
    "LAK": ("#111111", "#A2AAAD"), "MIN": ("#154734", "#A6192E"),
    "MTL": ("#AF1E2D", "#192168"), "NJD": ("#CE1126", "#000000"),
    "NSH": ("#FFB81C", "#041E42"), "NYI": ("#00539B", "#F47D30"),
    "NYR": ("#0038A8", "#CE1126"), "OTT": ("#C52032", "#000000"),
    "PHI": ("#F74902", "#000000"), "PIT": ("#FCB514", "#000000"),
    "SEA": ("#001628", "#99D9D9"), "SJS": ("#006D75", "#000000"),
    "STL": ("#002F87", "#FCB514"), "TBL": ("#002868", "#FFFFFF"),
    "TOR": ("#00205B", "#FFFFFF"), "UTA": ("#71AFE5", "#000000"),
    "VAN": ("#00205B", "#00843D"), "VGK": ("#B4975A", "#333F42"),
    "WPG": ("#041E42", "#004C97"), "WSH": ("#C8102E", "#041E42"),
}

DEFAULT_COLORS = ("#334155", "#475569")

_FONT_DIR = Path(__file__).parent / "fonts"

# Dark-theme tokens from design/tokens.json
BG = (11, 18, 32)
SURFACE = (18, 27, 45)
SURFACE_SUNKEN = (7, 12, 23)
BORDER = (36, 48, 73)
INK = (238, 242, 247)
INK_MUTED = (154, 165, 184)
VOLT = (212, 255, 58)
DATA_1 = (111, 151, 255)

# Simple in-memory cache with TTL
_cache: Dict[int, Tuple[bytes, float]] = {}
_CACHE_TTL = 600  # 10 minutes


def _hex_to_rgb(hex_color: str) -> Tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _get_font(size: int, family: str = "text", weight: int = 500) -> ImageFont.FreeTypeFont:
    """Load a bundled brand font (display=Plus Jakarta Sans, text=Inter); fall back to system fonts."""
    name = "plus-jakarta-sans" if family == "display" else "inter"
    candidates = [
        _FONT_DIR / f"{name}-latin-{weight}-normal.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/System/Library/Fonts/SFNSText.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(str(path), size)
        except (OSError, IOError):
            continue
    return ImageFont.load_default()


def _compute_percentiles(
    player_id: int, league_players: List[Dict[str, Any]], is_goalie: bool
) -> Dict[str, int]:
    """Compute percentile ranks for a player against the league."""
    if is_goalie:
        metrics = ["wins", "save_pct", "goals_against_average", "shutouts", "games_started", "shots_against"]
        lower_is_better = {"goals_against_average"}
    else:
        metrics = ["goals", "assists", "shooting_pct", "toi_per_game", "pp_points", "plus_minus"]
        lower_is_better = set()

    target = next((p for p in league_players if p.get("player_id") == player_id), None)
    if not target or len(league_players) < 2:
        return {}

    percentiles = {}
    for metric in metrics:
        # Unknown values get no bar and don't count against anyone else.
        val = target.get(metric)
        known = [p[metric] for p in league_players if p.get(metric) is not None]
        if val is None or len(known) < 2:
            continue
        pct = round(sum(1 for v in known if v < val) / (len(known) - 1) * 100)
        if metric in lower_is_better:
            pct = 100 - pct
        percentiles[metric] = max(0, min(100, pct))

    return percentiles


def _fetch_image(url: str) -> Optional[Image.Image]:
    """Download an image from URL, return as PIL Image or None."""
    # Pillow does not support SVG decoding by default.
    if url.lower().endswith(".svg"):
        return None
    try:
        resp = httpx.get(url, timeout=5.0, follow_redirects=True)
        if resp.status_code == 200:
            return Image.open(io.BytesIO(resp.content)).convert("RGBA")
    except Exception:
        pass
    return None


def _get_team_logo_url(abbr: str) -> str:
    return f"https://assets.nhle.com/logos/nhl/svg/{abbr.upper()}_light.svg"


# Friendly label mapping for percentile bars
_SKATER_LABELS = {
    "goals": "Goals",
    "assists": "Assists",
    "shooting_pct": "SH%",
    "toi_per_game": "TOI",
    "pp_points": "PPP",
    "plus_minus": "+/-",
}

_GOALIE_LABELS = {
    "wins": "Wins",
    "save_pct": "SV%",
    "goals_against_average": "GAA",
    "shutouts": "SO",
    "games_started": "GS",
    "shots_against": "SA",
}


def _shown(value: Any, spec: str = "") -> str:
    """A stat as printed on the card: unknown is a dash, a real zero is 0."""
    if value is None:
        return "-"
    return format(float(value), spec) if spec else str(value)


def generate_player_card(
    player: Dict[str, Any],
    season: Dict[str, Any],
    season_type: str,
    league_players: List[Dict[str, Any]],
) -> bytes:
    """Render a 1200x630 trading-card PNG and return bytes."""
    player_id = player.get("id", 0)

    # Check cache
    cached = _cache.get(player_id)
    if cached and (time.time() - cached[1]) < _CACHE_TTL:
        return cached[0]

    team_abbr = player.get("teamAbbr") or ""
    primary_hex, secondary_hex = TEAM_COLORS.get(team_abbr, DEFAULT_COLORS)
    primary = _hex_to_rgb(primary_hex)
    secondary = _hex_to_rgb(secondary_hex)

    img = Image.new("RGB", (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(img)

    # Team colour accents: header band and thin footer rule
    draw.rectangle([0, 0, WIDTH, 14], fill=primary)
    draw.rectangle([0, HEIGHT - 6, WIDTH, HEIGHT], fill=secondary)

    # Fonts
    font_name = _get_font(44, "display", 800)
    font_sub = _get_font(24, "text", 500)
    font_section = _get_font(24, "display", 700)
    font_stat_label = _get_font(18, "text", 500)
    font_stat_val = _get_font(24, "display", 700)
    font_bar_label = _get_font(17, "text", 600)
    font_small = _get_font(16, "text", 500)

    # Headshot on a surface card with a team-colour ring
    headshot_x, headshot_y = 60, 60
    headshot_size = 200
    draw.rounded_rectangle(
        [headshot_x - 6, headshot_y - 6, headshot_x + headshot_size + 6, headshot_y + headshot_size + 6],
        radius=16,
        fill=SURFACE,
        outline=primary,
        width=3,
    )
    headshot_url = player.get("headshot")
    if headshot_url:
        headshot_img = _fetch_image(headshot_url)
        if headshot_img:
            headshot_img = headshot_img.resize(
                (headshot_size, headshot_size), Image.LANCZOS
            )
            img.paste(headshot_img, (headshot_x, headshot_y), headshot_img)

    # Team logo (top-right corner)
    if team_abbr:
        logo_size = 80
        logo_x = WIDTH - logo_size - 40
        logo_y = 40
        logo_url = _get_team_logo_url(team_abbr)
        logo_img = _fetch_image(logo_url)
        if logo_img:
            logo_img = logo_img.resize((logo_size, logo_size), Image.LANCZOS)
            img.paste(logo_img, (logo_x, logo_y), logo_img)
        else:
            # Fallback badge so the top-right team mark still renders if logo fetch/format fails.
            draw.rounded_rectangle(
                [logo_x, logo_y, logo_x + logo_size, logo_y + logo_size],
                radius=14,
                fill=SURFACE,
                outline=primary,
                width=3,
            )
            badge_font = _get_font(26, "display", 800)
            badge_text = str(team_abbr).upper()[:3]
            bbox = draw.textbbox((0, 0), badge_text, font=badge_font)
            text_w = bbox[2] - bbox[0]
            text_h = bbox[3] - bbox[1]
            text_x = logo_x + (logo_size - text_w) / 2 - bbox[0]
            text_y = logo_y + (logo_size - text_h) / 2 - bbox[1]
            draw.text((text_x, text_y), badge_text, fill=INK, font=badge_font)

    # Player name
    name_x = headshot_x + headshot_size + 40
    name = f"{player.get('firstName', '')} {player.get('lastName', '')}".upper()
    draw.text((name_x, 70), name, fill=INK, font=font_name)

    # Position + team
    pos_team = f"{player.get('position', '')}  ·  {team_abbr}"
    draw.text((name_x, 120), pos_team, fill=INK_MUTED, font=font_sub)

    # Season stat line
    is_goalie = season_type == "goalie"
    stat_y = 170
    if is_goalie:
        stat_items = [
            ("GP", _shown(season.get("games_played"))),
            ("W", _shown(season.get("wins"))),
            ("SV%", _shown(season.get("save_pct"), ".3f")),
            ("GAA", _shown(season.get("goals_against_average"), ".2f")),
        ]
    else:
        stat_items = [
            ("GP", _shown(season.get("games_played"))),
            ("PTS", _shown(season.get("points"))),
            ("G", _shown(season.get("goals"))),
            ("A", _shown(season.get("assists"))),
        ]

    x_offset = name_x
    for label, value in stat_items:
        draw.text((x_offset, stat_y), str(label), fill=INK_MUTED, font=font_stat_label)
        draw.text((x_offset, stat_y + 24), str(value), fill=INK, font=font_stat_val)
        x_offset += 120

    # Percentile bars
    percentiles = _compute_percentiles(player_id, league_players, is_goalie)
    labels_map = _GOALIE_LABELS if is_goalie else _SKATER_LABELS

    bar_x = 60
    bar_y_start = 330
    bar_height = 20
    bar_max_width = 330
    bar_spacing = 40

    if percentiles:
        draw.text((bar_x, bar_y_start - 45), "League percentiles", fill=INK, font=font_section)

        shown = [(key, label) for key, label in labels_map.items() if key in percentiles]
        # The single volt moment: the player's best percentile
        top_key = max((key for key, _ in shown), key=percentiles.get)

        for i, (key, label) in enumerate(shown):
            pct = percentiles[key]
            y = bar_y_start + i * bar_spacing

            draw.text((bar_x, y), label, fill=INK_MUTED, font=font_bar_label)

            bx = bar_x + 76
            draw.rounded_rectangle(
                [bx, y + 2, bx + bar_max_width, y + bar_height],
                radius=4,
                fill=SURFACE,
            )
            fill_width = max(6, int(bar_max_width * pct / 100))
            draw.rounded_rectangle(
                [bx, y + 2, bx + fill_width, y + bar_height],
                radius=4,
                fill=VOLT if key == top_key else DATA_1,
            )
            draw.text(
                (bx + bar_max_width + 12, y),
                f"{pct}%",
                fill=INK,
                font=font_bar_label,
            )

    # Right side: larger stat highlight on a surface panel
    right_x = 700
    right_y = 310
    if not is_goalie:
        highlight_stats = [
            ("POINTS", _shown(season.get("points"))),
            ("GOALS", _shown(season.get("goals"))),
            ("ASSISTS", _shown(season.get("assists"))),
        ]
    else:
        highlight_stats = [
            ("WINS", _shown(season.get("wins"))),
            ("SHUTOUTS", _shown(season.get("shutouts"))),
            ("SAVE %", _shown(season.get("save_pct"), ".3f")),
        ]

    draw.rounded_rectangle(
        [right_x - 30, right_y - 20, WIDTH - 60, right_y + 3 * 85 - 10],
        radius=16,
        fill=SURFACE,
        outline=BORDER,
        width=1,
    )
    big_font = _get_font(56, "display", 800)
    label_font = _get_font(20, "text", 600)
    for i, (label, val) in enumerate(highlight_stats):
        y = right_y + i * 85
        draw.text((right_x, y), str(val), fill=INK, font=big_font)
        draw.text((right_x + 190, y + 28), label, fill=INK_MUTED, font=label_font)

    # Footer: wordmark (jd ExtraBold, analytics Medium) + volt dot
    wm_y = HEIGHT - 48
    font_wm_jd = _get_font(22, "display", 800)
    font_wm_rest = _get_font(22, "display", 500)
    jd_w = draw.textlength("jd", font=font_wm_jd)
    draw.text((60, wm_y), "jd", fill=INK, font=font_wm_jd)
    draw.text((60 + jd_w, wm_y), "analytics", fill=INK, font=font_wm_rest)

    season_id = season.get("season_id")
    if season_id:
        s = str(season_id)
        season_label = f"{s[:4]}-{s[4:]}" if len(s) == 8 else str(season_id)
        tw = draw.textlength(season_label, font=font_small)
        draw.text((WIDTH - 60 - tw, HEIGHT - 44), season_label, fill=INK_MUTED, font=font_small)

    # Export
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    png_bytes = buf.getvalue()

    _cache[player_id] = (png_bytes, time.time())
    return png_bytes
