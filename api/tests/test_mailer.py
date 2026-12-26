import smtplib

from app.core.config import get_settings
from app.services import mailer


def test_sender_is_the_mailbox_by_default(monkeypatch):
    s, sent = get_settings(), []

    class FakeSMTP:
        def __init__(self, host, port, **kw):
            assert (host, port) == ("smtp.hostinger.com", 465)

        def __enter__(self):
            return self

        def __exit__(self, *a):
            pass

        def login(self, user, password):
            pass

        def send_message(self, msg):
            sent.append(msg["From"])

    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeSMTP)
    for key, value in {"smtp_host": "smtp.hostinger.com", "smtp_port": 465, "smtp_user": "hello@patchneedle.com", "mail_from": ""}.items():
        monkeypatch.setattr(s, key, value)
    mailer.send_mail("a@example.com", "Hi", "Text", html="<p>Hi</p>")
    monkeypatch.setattr(s, "mail_from", "Shop <shop@patchneedle.com>")
    mailer.send_mail("a@example.com", "Hi", "Text")
    assert sent == ["Patch Needle <hello@patchneedle.com>", "Shop <shop@patchneedle.com>"]
