import logging
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

log = logging.getLogger("patchneedle.mail")


def send_mail(to: str, subject: str, body: str) -> None:
    s = get_settings()
    if not s.smtp_host:
        # Development fallback: no SMTP configured, so show the message in the server log.
        log.warning("MAIL (not sent, SMTP not configured) to=%s subject=%s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.mail_from, to, subject
    msg.set_content(body)
    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
        smtp.starttls()
        if s.smtp_user:
            smtp.login(s.smtp_user, s.smtp_password)
        smtp.send_message(msg)


def send_login_code(to: str, code: str) -> None:
    send_mail(
        to,
        "Your Patch Needle sign-in code",
        f"Your sign-in code is {code}.\n\nIt expires in 10 minutes. If you did not ask for it, ignore this email.",
    )
