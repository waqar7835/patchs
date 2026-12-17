"""Stripe wrapper. Kept thin so tests can swap it for a fake."""

from dataclasses import dataclass

import stripe

from app.core.config import get_settings


class NotConfigured(RuntimeError):
    pass


@dataclass
class CheckoutResult:
    session_id: str
    url: str


class StripeGateway:
    def _key(self) -> str:
        key = get_settings().stripe_secret_key
        if not key:
            raise NotConfigured("Payments are not configured yet.")
        return key

    def create_checkout(
        self,
        *,
        currency: str,
        lines: list[dict],  # {"name": str, "unit_amount": int, "quantity": int}
        reference: str,
        metadata: dict[str, str],
        customer_email: str,
        collect_shipping_country: str | None,
        success_path: str,
        cancel_path: str,
    ) -> CheckoutResult:
        s = get_settings()
        params: dict = {
            "mode": "payment",
            "customer_email": customer_email,
            "client_reference_id": reference,
            "metadata": metadata,
            "payment_intent_data": {"metadata": metadata},
            "line_items": [
                {
                    "quantity": ln["quantity"],
                    "price_data": {
                        "currency": currency.lower(),
                        "unit_amount": ln["unit_amount"],
                        "product_data": {"name": ln["name"]},
                    },
                }
                for ln in lines
            ],
            "success_url": f"{s.site_url}{success_path}",
            "cancel_url": f"{s.site_url}{cancel_path}",
        }
        if collect_shipping_country:
            params["shipping_address_collection"] = {"allowed_countries": [collect_shipping_country]}
        session = stripe.checkout.Session.create(api_key=self._key(), **params)
        return CheckoutResult(session_id=session.id, url=session.url)

    def parse_event(self, payload: bytes, signature: str) -> dict:
        secret = get_settings().stripe_webhook_secret
        if not secret:
            raise NotConfigured("Webhook secret is not configured.")
        event = stripe.Webhook.construct_event(payload, signature, secret)
        return event.to_dict() if hasattr(event, "to_dict") else dict(event)


def get_stripe() -> StripeGateway:
    return StripeGateway()
