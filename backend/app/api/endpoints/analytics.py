"""Analytics endpoints."""
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import Contact

router = APIRouter()


@router.get("/summary")
def analytics_summary(db: Session = Depends(get_db)):
    total = db.query(func.count(Contact.id)).scalar() or 0
    by_intent = (
        db.query(Contact.intent, func.count(Contact.id))
        .group_by(Contact.intent)
        .all()
    )
    return {
        "total": total,
        "by_intent": {k: v for k, v in by_intent},
    }
