"""Every email the shop sends, in the look of the website (cream, navy, orange, stitched lines).

Plain tables and inline styles, because email programs ignore most modern CSS. Everything that
comes from a person is escaped.
"""

from dataclasses import dataclass
from html import escape

from app.core.config import get_settings
from app.models import CustomRequest, Order
from app.services.site import SiteSettings, notify_list

NAVY, CREAM, CARD, LINE, ORANGE, MUTED = "#1b2b47", "#f6eedc", "#faf5e8", "#d9c9a5", "#d4531e", "#4a4f5c"
SERIF = "Fraunces,Georgia,'Times New Roman',serif"
SANS = "'DM Sans',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"


@dataclass
class Mail:
    to: str
    subject: str
    text: str
    html: str
    reply_to: str | None = None


def money(minor: int, currency: str) -> str:
    return f"{'£' if currency == 'GBP' else '$'}{minor / 100:,.2f}"


def _url(path: str) -> str:
    return get_settings().site_url.rstrip("/") + path


def _table(rows: list[tuple[str, str]], total_last: bool = False) -> str:
    out = []
    for i, (label, value) in enumerate(rows):
        strong = total_last and i == len(rows) - 1
        style = f"padding:9px 0;border-top:1px {'solid' if strong else 'dashed'} {LINE};font-size:15px;" + ("font-weight:700;" if strong else "")
        out.append(
            f'<tr><td style="{style}color:{NAVY if strong else MUTED};">{escape(label)}</td>'
            f'<td align="right" style="{style}color:{NAVY};">{escape(value)}</td></tr>'
        )
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 4px;">{"".join(out)}</table>'


def build(
    site: SiteSettings, to: str, subject: str, title: str, paragraphs: list[str], *,
    rows: list[tuple[str, str]] | None = None, total_last: bool = False, code: str = "",
    button: tuple[str, str] | None = None, quote: str = "", reply_to: str | None = None,
) -> Mail:
    brand = escape(site.trading_name)
    logo = _url(site.logo or "/images/logo.png?v=2")
    body = "".join(
        f'<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:{NAVY};">{escape(p)}</p>' for p in paragraphs
    )
    if code:
        body += (
            f'<div style="margin:20px 0;padding:18px;text-align:center;background:{CREAM};border:2px dashed {ORANGE};'
            f'border-radius:14px;font-size:34px;font-weight:700;letter-spacing:10px;color:{NAVY};">{escape(code)}</div>'
        )
    if rows:
        body += _table(rows, total_last)
    if quote:
        body += (
            f'<div style="margin:18px 0 4px;padding:14px 16px;background:{CREAM};border-left:4px solid {ORANGE};'
            f'border-radius:8px;font-size:15px;line-height:1.6;white-space:pre-wrap;color:{NAVY};">{escape(quote)}</div>'
        )
    if button:
        body += (
            f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 6px;"><tr>'
            f'<td style="background:{ORANGE};border-radius:999px;"><a href="{escape(button[1])}" style="display:inline-block;'
            f'padding:14px 30px;font-family:{SANS};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">'
            f"{escape(button[0])}</a></td></tr></table>"
        )
    legal = " · ".join(
        escape(x) for x in (site.legal_name, " ".join(site.address.split()), site.contact_email, site.phone) if x
    )
    html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>{escape(subject)}</title></head>
<body style="margin:0;padding:0;background:{CREAM};font-family:{SANS};">
<div style="display:none;max-height:0;overflow:hidden;">{escape(paragraphs[0] if paragraphs else title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{CREAM};"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td align="center" style="background:{CARD};border-radius:20px 20px 0 0;border-bottom:2px dashed #e3cd9a;padding:18px 24px;">
<a href="{escape(_url('/'))}" style="font-family:{SERIF};font-size:26px;font-weight:700;color:{NAVY};text-decoration:none;"><img src="{escape(logo)}" alt="{brand}" height="72" style="display:inline-block;height:72px;width:auto;border:0;"></a></td></tr>
<tr><td style="background:{CARD};padding:32px 34px 34px;font-family:{SANS};">
<h1 style="margin:0 0 16px;font-family:{SERIF};font-size:28px;line-height:1.2;font-weight:700;color:{NAVY};">{escape(title)}</h1>
{body}</td></tr>
<tr><td align="center" style="background:{NAVY};border-radius:0 0 20px 20px;padding:20px 24px;font-family:{SANS};font-size:13px;line-height:1.6;color:{CREAM};">
<strong>{brand}</strong> · <a href="{escape(_url('/'))}" style="color:{CREAM};">{escape(get_settings().site_url.split('://')[-1].rstrip('/'))}</a>{'<br>' + legal if legal else ''}</td></tr>
</table></td></tr></table></body></html>"""

    lines = [title, "", *[p + "\n" for p in paragraphs]]
    if code:
        lines += [code, ""]
    if rows:
        lines += [f"{a}: {b}" for a, b in rows] + [""]
    if quote:
        lines += [quote, ""]
    if button:
        lines += [f"{button[0]}: {button[1]}", ""]
    lines += ["--", site.trading_name, _url("/")]
    return Mail(to, subject, "\n".join(lines), html, reply_to)


def _to_admins(site: SiteSettings, subject: str, title: str, paragraphs: list[str], **kw) -> list[Mail]:
    kw.setdefault("button", ("Open the back office", _url("/admin")))
    return [build(site, to, subject, title, paragraphs, **kw) for to in notify_list(site)]


def _address(a: dict | None) -> str:
    keys = ("name", "line1", "line2", "city", "state", "postal_code", "country")
    return ", ".join(a[k] for k in keys if a.get(k)) if a else ""


# ------------------------------------------------------------------ sign-in and contact

def login_code(site: SiteSettings, to: str, code: str) -> Mail:
    return build(
        site, to, f"{code} is your {site.trading_name} sign-in code", "Your sign-in code",
        ["Enter this code on the sign-in page. It works once and expires in 10 minutes."],
        code=code, quote="If you did not ask for this code, you can ignore this email.",
    )


def test_message(site: SiteSettings, to: str) -> Mail:
    return build(
        site, to, f"{site.trading_name}: test email", "Your emails are working",
        ["This is a test from your back office. Customers get their emails in this design."],
        button=("Open the back office", _url("/admin")),
    )


def contact_message(site: SiteSettings, name: str, email: str, whatsapp: str, message: str) -> list[Mail]:
    return _to_admins(
        site, f"New message from {name}", "New contact message", [f"{name} wrote to you through the website."],
        rows=[("Email", email), ("WhatsApp", whatsapp or "-")], quote=message, reply_to=email,
    )


# ------------------------------------------------------------------ ready-made orders

def _order_rows(o: Order) -> list[tuple[str, str]]:
    rows = [(f"{i.name} × {i.quantity}", money(i.unit_price_minor * i.quantity, o.currency)) for i in o.items]
    if o.discount_minor:
        rows.append((f"Discount ({o.discount_percent}% off)", "−" + money(o.discount_minor, o.currency)))
    rows.append(("Shipping", money(o.shipping_minor, o.currency)))
    rows.append(("Total paid (taxes included)", money(o.total_minor, o.currency)))
    return rows


def order_paid(site: SiteSettings, o: Order, customer: str) -> list[Mail]:
    address = _address(o.ship_to)
    mails = [
        build(
            site, customer, f"Order {o.number} confirmed", "Thank you for your order",
            [
                f"We have your payment and are getting order {o.number} ready. "
                f"It ships in {site.ready_min_days} to {site.ready_max_days} days, and we will email you the tracking details.",
                *([f"Delivering to: {address}"] if address else []),
            ],
            rows=_order_rows(o), total_last=True, button=("View your order", _url(f"/account/orders/{o.number}")),
            reply_to=site.contact_email or None,
        )
    ]
    return mails + _to_admins(
        site, f"New order {o.number}: {money(o.total_minor, o.currency)}", f"New paid order {o.number}",
        [f"Customer: {customer}", f"Ship to: {address or 'no address received'}",
         *([f"PLEASE CHECK: {o.payment_note}"] if o.payment_note else [])],
        rows=_order_rows(o), total_last=True,
    )


def shipped(site: SiteSettings, to: str, number: str, kind: str, carrier: str, tracking: str, url: str) -> Mail:
    rows = [("Carrier", carrier or "-")] + ([("Tracking number", tracking)] if tracking else [])
    return build(
        site, to, f"Your order {number} is on its way", "Your patches are on their way",
        [f"We have posted {number}."], rows=rows,
        button=("Track your parcel", url) if url else ("View your order", _url(f"/account/{kind}/{number}")),
        reply_to=site.contact_email or None,
    )


# ------------------------------------------------------------------ custom requests

def _request_rows(r: CustomRequest) -> list[tuple[str, str]]:
    rows = [("Type", "DTF" if r.type == "dtf" else "Embroidered"), ("Quantity", str(r.quantity))]
    if r.width_mm or r.height_mm:
        rows.append(("Size", f"{r.width_mm or '?'} × {r.height_mm or '?'} mm"))
    if r.colors:
        rows.append(("Colours", str(r.colors)))
    if r.artwork_name:
        rows.append(("Artwork", r.artwork_name))
    return rows


def _view(r: CustomRequest, label: str = "View your request") -> tuple[str, str]:
    return label, _url(f"/account/requests/{r.number}")


def request_received(site: SiteSettings, r: CustomRequest, customer: str) -> list[Mail]:
    return [
        build(
            site, customer, f"We received your request {r.number}", "We received your request",
            ["Thank you. We are looking at your design and will email you a quote. Nothing is charged until you approve it."],
            rows=_request_rows(r), button=_view(r), reply_to=site.contact_email or None,
        ),
        *_to_admins(site, f"New custom request {r.number}", f"New custom request {r.number}",
                    [f"From {customer}. Send a quote from the back office."],
                    rows=_request_rows(r), quote=r.notes, reply_to=customer),
    ]


def quote_ready(site: SiteSettings, r: CustomRequest, customer: str) -> Mail:
    return build(
        site, customer, f"Your quote {r.number} is ready", "Your quote is ready",
        ["Review it in your account. Nothing is charged until you approve."],
        rows=[("Quote (taxes included)", money(r.quote_total_minor or 0, r.currency)),
              ("Deposit to start", money(r.deposit_minor or 0, r.currency)),
              ("Balance before shipping", money(r.balance_minor or 0, r.currency))],
        quote=r.quote_note, button=_view(r, "Review your quote"), reply_to=site.contact_email or None,
    )


def deposit_paid(site: SiteSettings, r: CustomRequest, customer: str) -> list[Mail]:
    amount = money(r.deposit_minor or 0, r.currency)
    return [
        build(site, customer, f"Deposit received for {r.number}", "Deposit received, thank you",
              [f"We have your deposit and can start making your patches. Production takes about {site.custom_min_days} to {site.custom_max_days} days."],
              rows=[("Deposit paid", amount), ("Balance before shipping", money(r.balance_minor or 0, r.currency))],
              button=_view(r), reply_to=site.contact_email or None),
        *_to_admins(site, f"Deposit paid for {r.number}", f"Deposit paid: {r.number}",
                    [f"{customer} paid the deposit of {amount}. You can start production."]),
    ]


def balance_due(site: SiteSettings, r: CustomRequest, customer: str) -> Mail:
    return build(
        site, customer, f"Your patches {r.number} are ready", "Your patches are finished",
        ["Pay the balance and we will ship them with tracking."],
        rows=[("Balance due", money(r.balance_minor or 0, r.currency))],
        button=_view(r, "Pay the balance"), reply_to=site.contact_email or None,
    )


def balance_paid(site: SiteSettings, r: CustomRequest, customer: str) -> list[Mail]:
    amount = money(r.balance_minor or 0, r.currency)
    return [
        build(site, customer, f"Balance received for {r.number}", "Balance received, thank you",
              ["Your patches are paid in full. We will email you the tracking details when they ship."],
              rows=[("Balance paid", amount)], button=_view(r), reply_to=site.contact_email or None),
        *_to_admins(site, f"Balance paid for {r.number}: ready to ship", f"Ready to ship: {r.number}",
                    [f"{customer} paid the balance of {amount}.", f"Ship to: {_address(r.ship_to) or 'no address received'}"]),
    ]


def request_cancelled(site: SiteSettings, r: CustomRequest, customer: str) -> list[Mail]:
    return _to_admins(site, f"Request {r.number} was cancelled", f"Request {r.number} was cancelled",
                      [f"{customer} cancelled this request."])


def payment_problem(site: SiteSettings, number: str, note: str) -> list[Mail]:
    return _to_admins(site, f"Check a payment: {number}", f"Please check a payment for {number}", [note])
