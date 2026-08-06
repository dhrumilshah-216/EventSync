"""Leads endpoints."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.db.models import Contact

router = APIRouter()


class ContactCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    email: EmailStr
    company: str | None = None
    intent: str = Field(default="medium", pattern="^(high|medium|low)$")


class ContactBulkCreate(BaseModel):
    contacts: list[ContactCreate]


@router.post("/bulk")
def bulk_create_contacts(payload: ContactBulkCreate, db: Session = Depends(get_db)):
    """Bulk ingest contacts pushed from the offline client."""
    created = []
    for c in payload.contacts:
        obj = Contact(
            name=c.name,
            email=c.email,
            company=c.company,
            intent=c.intent,
            sync_status="synced",
        )
        db.add(obj)
        created.append(obj)
    db.commit()
    for obj in created:
        db.refresh(obj)
    return {"received": len(created), "contacts": [c.to_dict() for c in created]}


@router.get("")
def list_contacts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    rows = db.query(Contact).offset(skip).limit(limit).all()
    return {"total": len(rows), "contacts": [c.to_dict() for c in rows]}


@router.get("/{contact_id}")
def get_contact(contact_id: int, db: Session = Depends(get_db)):
    c = db.query(Contact).filter(Contact.id == contact_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Contact not found")
    return c.to_dict()
