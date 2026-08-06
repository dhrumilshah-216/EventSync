"""Audit endpoints."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import AuditLog

router = APIRouter()


@router.get("")
def list_audit_logs(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    rows = (
        db.query(AuditLog)
        .order_by(AuditLog.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return {"total": len(rows), "logs": [log_to_dict(r) for r in rows]}


def log_to_dict(r: AuditLog) -> dict:
    return {
        "id": r.id,
        "action": r.action,
        "entity_type": r.entity_type,
        "entity_id": r.entity_id,
        "details": r.details,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }
