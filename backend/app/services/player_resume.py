from pathlib import Path
from fpdf import FPDF
from fpdf.enums import XPos, YPos

from app.core.config import settings
from app.models import League, Player, Team


def _safe_text(value: str | None) -> str:
    """Convert unicode punctuation to latin-1 safe characters for built-in PDF fonts."""
    if not value:
        return ""
    replacements = {
        "\u2013": "-",
        "\u2014": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2022": "*",
        "\u00b7": "|",
        "\u20b9": "Rs ",
    }
    out = value
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    return out.encode("latin-1", errors="replace").decode("latin-1")


def generate_player_resume_pdf(player: Player, league: League | None, team: Team | None) -> bytes:
    """Generate an athletic Sportsmela Player Career Resume PDF."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    # Top broadcast header banner
    pdf.set_fill_color(7, 15, 51)
    pdf.rect(0, 0, 210, 34, "F")
    pdf.set_fill_color(242, 184, 75)
    pdf.rect(0, 34, 210, 2.2, "F")

    pdf.set_xy(14, 8)
    pdf.set_text_color(242, 184, 75)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 5, "SPORTSMELA  |  PLAYER CAREER RESUME", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_x(14)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 20)
    pdf.cell(0, 9, _safe_text(player.full_name.upper()), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_x(14)
    pdf.set_text_color(198, 210, 243)
    pdf.set_font("Helvetica", "", 10)
    league_line = f"{league.name} ({league.season})" if league else "Registered League Player"
    pdf.cell(
        0,
        5,
        _safe_text(f"Player #{player.player_number}  |  {league_line}  |  {player.playing_role}"),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )

    # Optional player photo on top right
    if player.photo_url and player.photo_url.startswith("/uploads/"):
        rel = player.photo_url.removeprefix("/uploads/")
        photo_path = Path(settings.UPLOAD_DIR) / rel
        if photo_path.is_file():
            try:
                pdf.image(str(photo_path), x=162, y=42, w=34, h=42)
            except Exception:
                pass

    # Profile summary section
    pdf.set_xy(14, 42)
    pdf.set_text_color(7, 15, 51)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(140, 7, "CRICKET CREDENTIALS & AUCTION PROFILE", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    specialties_str = ", ".join(player.specialties) if player.specialties else player.playing_role
    status_str = player.auction_status.upper()
    if team and player.auction_status in ("sold", "icon"):
        status_str = f"{status_str} to {team.name} (Rs {player.sold_price:,})"

    profile_rows = [
        ("Specialties / Roles", specialties_str),
        ("Category", player.category or player.playing_role),
        ("Age / City", f"{player.age or '-'} yrs  |  {player.city or 'India'}"),
        ("Batting Style", player.batting_style or "-"),
        ("Bowling Style", player.bowling_style or "-"),
        ("Experience", player.experience or "-"),
        ("Previous Teams", player.previous_teams or "None listed"),
        ("Base Price", f"Rs {player.base_price:,}"),
        ("Auction Status", status_str),
    ]

    pdf.set_font("Helvetica", "", 9.5)
    for label, value in profile_rows:
        pdf.set_x(14)
        pdf.set_text_color(90, 100, 120)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.cell(42, 6, _safe_text(label))
        pdf.set_text_color(15, 23, 42)
        pdf.set_font("Helvetica", "", 9.5)
        pdf.multi_cell(102, 6, _safe_text(value), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    # Career statistics grid
    y_after_profile = max(pdf.get_y() + 6, 90)
    pdf.set_xy(14, y_after_profile)
    pdf.set_text_color(7, 15, 51)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, "CAREER STATISTICS", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    stats_boxes = [
        ("MATCHES", str(player.matches_played)),
        ("TOTAL RUNS", str(player.total_runs)),
        ("WICKETS", str(player.total_wickets)),
        ("CATCHES / DISM.", str(player.fielding_dismissals)),
        ("HIGHEST SCORE", player.highest_score or "-"),
        ("BEST BOWLING", player.best_bowling or "-"),
    ]
    start_x = 14
    box_w = 30
    box_h = 18
    y_box = pdf.get_y() + 2
    for idx, (lbl, val) in enumerate(stats_boxes):
        bx = start_x + idx * (box_w + 0.5)
        pdf.set_fill_color(243, 245, 249)
        pdf.set_draw_color(216, 221, 232)
        pdf.rect(bx, y_box, box_w, box_h, "DF")
        pdf.set_xy(bx + 1.5, y_box + 2.5)
        pdf.set_font("Helvetica", "B", 7)
        pdf.set_text_color(90, 100, 120)
        pdf.cell(box_w - 3, 4, _safe_text(lbl))
        pdf.set_xy(bx + 1.5, y_box + 8.5)
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(7, 15, 51)
        pdf.cell(box_w - 3, 7, _safe_text(val))

    pdf.set_xy(14, y_box + box_h + 8)

    # Major Tournaments Won
    pdf.set_text_color(7, 15, 51)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, "MAJOR TOURNAMENTS WON", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(30, 41, 59)
    tournaments = (player.major_tournaments_won or "").strip()
    if tournaments:
        for line in [ln.strip() for ln in tournaments.replace(";", "\n").splitlines() if ln.strip()]:
            pdf.set_x(16)
            pdf.multi_cell(178, 6, _safe_text(f"* {line}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    else:
        pdf.set_x(14)
        pdf.cell(0, 6, "No major tournament titles listed yet.", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(4)

    # Career Achievements & Awards
    pdf.set_text_color(7, 15, 51)
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 7, "CAREER HIGHLIGHTS, AWARDS & BIO", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(30, 41, 59)
    achievements = (player.career_achievements or "").strip()
    bio = (player.career_bio or "").strip()
    if achievements:
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.cell(0, 6, "Awards & Honors:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 10)
        pdf.set_x(14)
        pdf.multi_cell(180, 6, _safe_text(achievements), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(2)
    if bio:
        pdf.set_x(14)
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.cell(0, 6, "Player Summary:", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 10)
        pdf.set_x(14)
        pdf.multi_cell(180, 6, _safe_text(bio), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    if not achievements and not bio:
        pdf.set_x(14)
        pdf.cell(0, 6, "Active tennis-ball circuit cricketer registered on Sportsmela.", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    # Footer
    pdf.set_y(-18)
    pdf.set_font("Helvetica", "I", 8)
    pdf.set_text_color(120, 130, 150)
    pdf.cell(0, 6, "Generated by Sportsmela - Tennis Ball Cricket Auction & League Platform", align="C")

    return bytes(pdf.output())
