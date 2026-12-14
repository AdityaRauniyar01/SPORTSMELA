import csv
import io
from fastapi import HTTPException
from fpdf import FPDF
from fpdf.enums import XPos, YPos
from sqlalchemy import asc, desc, select
from sqlalchemy.orm import Session

from app.models import AuctionLog, League, Player, Team


def build_auction_report(db: Session, league_id: int) -> dict:
    """Compute comprehensive post-auction analytics, squads, and purchase logs."""
    league = db.get(League, league_id)
    if not league:
        raise HTTPException(status_code=404, detail="League not found.")

    teams = db.scalars(
        select(Team).where(Team.league_id == league_id).order_by(asc(Team.paddle_number), asc(Team.id))
    ).all()
    players = db.scalars(
        select(Player).where(Player.league_id == league_id).order_by(asc(Player.player_number), asc(Player.id))
    ).all()
    logs = db.scalars(
        select(AuctionLog).where(AuctionLog.league_id == league_id).order_by(desc(AuctionLog.id))
    ).all()
    team_map = {t.id: t for t in teams}

    sold_players = [p for p in players if p.auction_status in ("sold", "icon")]
    unsold_players = [p for p in players if p.auction_status == "unsold"]
    pool_players = [p for p in players if p.auction_status == "pool"]

    total_spending = sum(p.sold_price for p in sold_players)
    avg_price = round(total_spending / len(sold_players)) if sold_players else 0
    highest_players = sorted(sold_players, key=lambda p: p.sold_price, reverse=True)

    purchases = [
        {
            "player_id": p.id,
            "player_number": p.player_number,
            "full_name": p.full_name,
            "playing_role": p.playing_role,
            "city": p.city,
            "base_price": p.base_price,
            "sold_price": p.sold_price,
            "auction_status": p.auction_status,
            "auction_round": p.auction_round,
            "team_id": p.team_id,
            "team_name": team_map[p.team_id].name if p.team_id in team_map else "",
            "team_short_code": team_map[p.team_id].short_code if p.team_id in team_map else "",
            "team_color": team_map[p.team_id].color if p.team_id in team_map else "#f2b84b",
        }
        for p in sorted(sold_players, key=lambda x: x.sold_price, reverse=True)
    ]

    team_squads = []
    for t in teams:
        t_players = [p for p in sold_players if p.team_id == t.id]
        spent = t.initial_purse - t.remaining_purse
        team_squads.append(
            {
                "team_id": t.id,
                "name": t.name,
                "short_code": t.short_code,
                "color": t.color,
                "owner_name": t.owner_name,
                "initial_purse": t.initial_purse,
                "remaining_purse": t.remaining_purse,
                "total_spent": spent,
                "icon_count": t.icon_count,
                "squad_count": len(t_players),
                "max_squad_size": t.max_squad_size,
                "players": [
                    {
                        "id": p.id,
                        "player_number": p.player_number,
                        "full_name": p.full_name,
                        "playing_role": p.playing_role,
                        "auction_status": p.auction_status,
                        "sold_price": p.sold_price,
                    }
                    for p in t_players
                ],
            }
        )

    return {
        "league": {
            "id": league.id,
            "name": league.name,
            "short_code": league.short_code,
            "season": league.season,
            "location": league.location,
            "status": league.status,
            "auction_date": league.auction_date,
        },
        "summary": {
            "total_players": len(players),
            "sold_count": len(sold_players),
            "unsold_count": len(unsold_players),
            "pool_count": len(pool_players),
            "total_spending": total_spending,
            "average_price": avg_price,
            "highest_price": highest_players[0].sold_price if highest_players else 0,
            "highest_player": highest_players[0].full_name if highest_players else None,
        },
        "purchases": purchases,
        "team_squads": team_squads,
        "unsold_players": [
            {
                "id": p.id,
                "player_number": p.player_number,
                "full_name": p.full_name,
                "playing_role": p.playing_role,
                "city": p.city,
                "base_price": p.base_price,
            }
            for p in unsold_players
        ],
        "highest_priced_players": purchases[:5],
        "activity_log": [
            {
                "id": l.id,
                "event_type": l.event_type,
                "message": l.message,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs[:50]
        ],
    }


def export_report_csv(report: dict) -> bytes:
    """Serialize auction purchase & squad summary into UTF-8 CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    lg = report["league"]
    sm = report["summary"]

    writer.writerow(["SPORTSMELA OFFICIAL AUCTION REPORT"])
    writer.writerow(["League", lg["name"], "Season", lg["season"], "Location", lg["location"]])
    writer.writerow(
        [
            "Total Sold",
            sm["sold_count"],
            "Unsold",
            sm["unsold_count"],
            "Total Spending (Rs)",
            sm["total_spending"],
            "Average Price (Rs)",
            sm["average_price"],
        ]
    )
    writer.writerow([])
    writer.writerow(["PURCHASED PLAYERS"])
    writer.writerow(["No.", "Player Name", "Role", "City", "Team", "Status", "Base Price (Rs)", "Sold Price (Rs)"])
    for p in report["purchases"]:
        writer.writerow(
            [
                p["player_number"],
                p["full_name"],
                p["playing_role"],
                p["city"],
                p["team_name"],
                p["auction_status"].upper(),
                p["base_price"],
                p["sold_price"],
            ]
        )

    writer.writerow([])
    writer.writerow(["TEAM PURSE & SQUAD SUMMARY"])
    writer.writerow(["Team", "Code", "Owner", "Initial Purse", "Spent", "Remaining Purse", "Players", "Icons"])
    for t in report["team_squads"]:
        writer.writerow(
            [
                t["name"],
                t["short_code"],
                t["owner_name"],
                t["initial_purse"],
                t["total_spent"],
                t["remaining_purse"],
                f"{t['squad_count']}/{t['max_squad_size']}",
                t["icon_count"],
            ]
        )

    if report["unsold_players"]:
        writer.writerow([])
        writer.writerow(["UNSOLD PLAYERS"])
        writer.writerow(["No.", "Player Name", "Role", "City", "Base Price (Rs)"])
        for u in report["unsold_players"]:
            writer.writerow([u["player_number"], u["full_name"], u["playing_role"], u["city"], u["base_price"]])

    return buf.getvalue().encode("utf-8")


def export_report_pdf(report: dict) -> bytes:
    """Generate a clean executive PDF auction report using FPDF2."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    lg = report["league"]
    sm = report["summary"]

    # Header bar
    pdf.set_fill_color(11, 26, 85)
    pdf.rect(0, 0, 210, 28, "F")
    pdf.set_text_color(242, 184, 75)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_xy(12, 7)
    pdf.cell(0, 7, "SPORTSMELA  |  OFFICIAL AUCTION REPORT", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "", 10)
    pdf.set_x(12)
    pdf.cell(0, 6, f"{lg['name']} ({lg['season']})  -  {lg['location']}", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(10)
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 7, "Auction Summary", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(
        0,
        6,
        f"Sold: {sm['sold_count']}   |   Unsold: {sm['unsold_count']}   |   "
        f"Total Spend: Rs {sm['total_spending']:,}   |   Avg Price: Rs {sm['average_price']:,}",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    if sm["highest_player"]:
        pdf.cell(
            0,
            6,
            f"Highest Buy: {sm['highest_player']} (Rs {sm['highest_price']:,})",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 7, "Team Purse & Squad Summary", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_fill_color(236, 239, 245)
    pdf.cell(48, 7, "Team", border=1, fill=True)
    pdf.cell(24, 7, "Squad", border=1, fill=True)
    pdf.cell(20, 7, "Icons", border=1, fill=True)
    pdf.cell(32, 7, "Initial Purse", border=1, fill=True)
    pdf.cell(32, 7, "Spent", border=1, fill=True)
    pdf.cell(32, 7, "Remaining", border=1, fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_font("Helvetica", "", 9)
    for t in report["team_squads"]:
        pdf.cell(48, 6.5, f"{t['name']} ({t['short_code']})"[:28], border=1)
        pdf.cell(24, 6.5, f"{t['squad_count']}/{t['max_squad_size']}", border=1)
        pdf.cell(20, 6.5, str(t["icon_count"]), border=1)
        pdf.cell(32, 6.5, f"Rs {t['initial_purse']:,}", border=1)
        pdf.cell(32, 6.5, f"Rs {t['total_spent']:,}", border=1)
        pdf.cell(32, 6.5, f"Rs {t['remaining_purse']:,}", border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(5)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 7, "Purchased Players", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "B", 9)
    pdf.cell(12, 7, "#", border=1, fill=True)
    pdf.cell(50, 7, "Player", border=1, fill=True)
    pdf.cell(34, 7, "Role", border=1, fill=True)
    pdf.cell(42, 7, "Team", border=1, fill=True)
    pdf.cell(22, 7, "Type", border=1, fill=True)
    pdf.cell(28, 7, "Price", border=1, fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_font("Helvetica", "", 9)
    for p in report["purchases"]:
        pdf.cell(12, 6.5, str(p["player_number"]), border=1)
        pdf.cell(50, 6.5, p["full_name"][:28], border=1)
        pdf.cell(34, 6.5, p["playing_role"][:19], border=1)
        pdf.cell(42, 6.5, p["team_name"][:23], border=1)
        pdf.cell(22, 6.5, p["auction_status"].upper(), border=1)
        pdf.cell(28, 6.5, f"Rs {p['sold_price']:,}", border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    if report["unsold_players"]:
        pdf.ln(5)
        pdf.set_font("Helvetica", "B", 11)
        pdf.cell(0, 7, "Unsold Players", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 9)
        for u in report["unsold_players"]:
            pdf.cell(
                0,
                6,
                f"#{u['player_number']} {u['full_name']} ({u['playing_role']}) - Base Rs {u['base_price']:,}",
                new_x=XPos.LMARGIN,
                new_y=YPos.NEXT,
            )

    return bytes(pdf.output())
