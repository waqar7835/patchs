import re
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.db import get_db
from app.models import ContactMessage
from app.services import emails, mailer
from app.services.site import get_site

router = APIRouter(tags=["contact"])

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")
PHONE_RE = re.compile(r"^\+?[0-9][0-9 ()\-]{5,22}$")


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(max_length=254)
    whatsapp: str = Field(default="", max_length=30)
    message: str = Field(min_length=5, max_length=4000)
    website: str = Field(default="", max_length=200)  # honeypot: real visitors leave it empty


@router.post("/api/v1/contact", status_code=201)
def send_contact(
    body: ContactIn,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    background: BackgroundTasks,
) -> dict[str, str]:
    ratelimit.check(f"contact:{ratelimit.client_ip(request)}", 5, 3600)
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    whatsapp = body.whatsapp.strip()
    if whatsapp and not PHONE_RE.match(whatsapp):
        raise HTTPException(status_code=422, detail="Enter your WhatsApp number with country code, for example +44 7700 900123.")
    if body.website:
        return {"status": "sent"}  # bot: pretend success, store nothing
    msg = ContactMessage(name=body.name.strip(), email=email, whatsapp=whatsapp, message=body.message.strip())
    db.add(msg)
    db.commit()
    # Sent after the answer; the message is already saved, so a mail problem cannot lose it.
    mails = emails.contact_message(get_site(db), msg.name, msg.email, msg.whatsapp, msg.message)
    background.add_task(mailer.deliver, mails)
    return {"status": "sent"}
