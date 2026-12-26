import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import get_settings

log = logging.getLogger("patchneedle.mail")


def send_mail(to: str, subject: str, body: str, html: str | None = None, reply_to: str | None = None) -> None:
    s = get_settings()
    subject = " ".join(subject.split())  # a header can never contain a line break
    if not s.smtp_host:
        # No SMTP configured, so show the message in the server log.
        log.warning("MAIL (not sent, SMTP not configured) to=%s subject=%s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"] = s.mail_from or f"Patch Needle <{s.smtp_user}>"
    msg["To"], msg["Subject"] = to, subject
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content(body)
    if html:
        msg.add_alternative(html, subtype="html")
    context = ssl.create_default_context()
    if s.smtp_port == 465:
        smtp = smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=15, context=context)
    else:
        smtp = smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15)
    with smtp:
        if s.smtp_port != 465:
            smtp.starttls(context=context)
        if s.smtp_user:
            smtp.login(s.smtp_user, s.smtp_password)
        smtp.send_message(msg)


def deliver(messages: list) -> None:
    """Send prepared emails (see emails.py) after the response. One failure never stops the rest."""
    for m in messages:
        try:
            send_mail(m.to, m.subject, m.text, html=m.html, reply_to=m.reply_to)
        except Exception:
            log.exception("Could not send email to=%s subject=%s", m.to, m.subject)
