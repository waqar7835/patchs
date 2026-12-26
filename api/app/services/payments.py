"""Stripe wrapper. Kept thin so tests can swap it for a fake."""

import logging
import time
from dataclasses import dataclass

import stripe

from app.core.config import get_settings

log = logging.getLogger("patchneedle.payments")

# Stripe's shortest allowed lifetime is 30 minutes; one more minute allows for clock differences.
CHECKOUT_SECONDS = 31 * 60


class NotConfigured(RuntimeError):
    pass


class PaymentError(RuntimeError):
    """Stripe refused or could not be reached. The message is safe to show the customer."""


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
        site_url = get_settings().site_url.rstrip("/")
        params: dict = {
            "mode": "payment",
            "customer_email": customer_email,
            "client_reference_id": reference,
            "metadata": metadata,
            "payment_intent_data": {"metadata": metadata},
            "expires_at": int(time.time()) + CHECKOUT_SECONDS,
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
            "success_url": f"{site_url}{success_path}",
            "cancel_url": f"{site_url}{cancel_path}",
        }
        if collect_shipping_country:
            params["shipping_address_collection"] = {"allowed_countries": [collect_shipping_country]}
        try:
            session = stripe.checkout.Session.create(api_key=self._key(), **params)
        except stripe.StripeError as exc:
            log.exception("Stripe checkout could not be created for %s", reference)
            raise PaymentError("We could not start the payment. Please try again in a moment.") from exc
        return CheckoutResult(session_id=session.id, url=session.url)

    def expire_checkout(self, session_id: str) -> bool:
        """Close an open payment page so it can no longer be paid. False = it was already paid."""
        key = self._key()
        try:
            stripe.checkout.Session.expire(session_id, api_key=key)
            return True
        except stripe.InvalidRequestError:
            pass  # not open any more: find out whether it was paid or just ran out
        except stripe.StripeError as exc:
            raise PaymentError("We could not reach the payment service. Please try again in a moment.") from exc
        try:
            return stripe.checkout.Session.retrieve(session_id, api_key=key).status != "complete"
        except stripe.InvalidRequestError:
            return True  # Stripe does not know it (for example after switching from test to live keys)
        except stripe.StripeError as exc:
            raise PaymentError("We could not reach the payment service. Please try again in a moment.") from exc

    def parse_event(self, payload: bytes, signature: str) -> dict:
        secret = get_settings().stripe_webhook_secret
        if not secret:
            raise NotConfigured("Webhook secret is not configured.")
        event = stripe.Webhook.construct_event(payload, signature, secret)
        return event.to_dict() if hasattr(event, "to_dict") else dict(event)


def get_stripe() -> StripeGateway:
    return StripeGateway()
