from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.reports import build_auction_report, export_report_csv, export_report_pdf


router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/{league_id}")
def get_report(league_id: int, db: Session = Depends(get_db)):
    return build_auction_report(db, league_id)


@router.get("/{league_id}/csv")
def download_csv(league_id: int, db: Session = Depends(get_db)):
    report = build_auction_report(db, league_id)
    content = export_report_csv(report)
    code = report["league"]["short_code"].lower()
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{code}_auction_report.csv"'},
    )


@router.get("/{league_id}/pdf")
def download_pdf(league_id: int, db: Session = Depends(get_db)):
    report = build_auction_report(db, league_id)
    content = export_report_pdf(report)
    code = report["league"]["short_code"].lower()
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{code}_auction_report.pdf"'},
    )
