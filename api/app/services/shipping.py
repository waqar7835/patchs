"""Shippo wrapper: buys a Royal Mail (UK) or USPS (US) label for a parcel."""

from dataclasses import dataclass

import httpx

from app.core.config import get_settings
from app.services.site import SiteSettings

API = "https://api.goshippo.com"
CARRIERS = {"UK": "royal_mail", "US": "usps"}


class ShippingError(RuntimeError):
    """No label was bought. It is safe to try again."""


class LabelUncertain(ShippingError):
    """Shippo was asked to buy the label but did not answer. Trying again could pay twice."""


@dataclass
class Label:
    carrier: str
    tracking_number: str
    tracking_url: str
    label_url: str


class ShippoGateway:
    def buy_label(self, *, country: str, ship_to: dict, site: SiteSettings, weight_g: int, email: str = "") -> Label:
        s = get_settings()
        if not s.shippo_api_key:
            raise ShippingError("Shippo is not configured yet. You can enter the tracking details by hand instead.")
        origin = site.ship_from(country)
        if not (origin.street1 and origin.city and origin.zip):
            raise ShippingError(f"Add the {country} ship-from address in Settings first.")
        headers = {"Authorization": f"ShippoToken {s.shippo_api_key}"}
        sender = {
            **origin.model_dump(),
            "name": origin.name or site.trading_name,
            "country": "GB" if country == "UK" else "US",
        }
        recipient = {
            "name": ship_to.get("name") or "Customer",
            "street1": ship_to.get("line1", ""),
            "street2": ship_to.get("line2", ""),
            "city": ship_to.get("city", ""),
            "state": ship_to.get("state", ""),
            "zip": ship_to.get("postal_code", ""),
            "country": ship_to.get("country", ""),
            "email": email,
        }
        parcel = {
            "length": str(site.parcel_length_cm),
            "width": str(site.parcel_width_cm),
            "height": str(site.parcel_height_cm),
            "distance_unit": "cm",
            "weight": str(weight_g),
            "mass_unit": "g",
        }
        with httpx.Client(timeout=30, headers=headers) as c:
            try:
                shipment = c.post(
                    f"{API}/shipments/",
                    json={"address_from": sender, "address_to": recipient, "parcels": [parcel], "async": False},
                )
                shipment.raise_for_status()
                rates = shipment.json().get("rates", [])
            except (httpx.HTTPError, ValueError) as exc:
                raise ShippingError(f"Shippo request failed: {exc}") from exc
            wanted = CARRIERS[country]
            preferred = [r for r in rates if r.get("provider", "").lower().replace(" ", "_") == wanted]
            pool = preferred or rates
            if not pool:
                raise ShippingError("No shipping rates were returned for this address.")
            rate = min(pool, key=lambda r: float(r["amount"]))
            try:
                tx = c.post(
                    f"{API}/transactions/",
                    json={"rate": rate["object_id"], "label_file_type": "PDF", "async": False},
                )
                if 400 <= tx.status_code < 500:
                    raise ShippingError(f"Shippo refused the label (error {tx.status_code}).")
                tx.raise_for_status()
                data = tx.json()
            except (httpx.HTTPError, ValueError) as exc:
                raise LabelUncertain(
                    "Shippo did not confirm the label. Look in Shippo whether it was bought, then enter the tracking details by hand."
                ) from exc
        if data.get("status") in ("QUEUED", "WAITING"):
            raise LabelUncertain("Shippo is still making the label. Open it in Shippo, then enter the tracking details by hand.")
        if data.get("status") != "SUCCESS":
            raise ShippingError("Shippo could not create the label.")
        return Label(
            carrier=rate.get("provider", wanted),
            tracking_number=data.get("tracking_number") or "",
            tracking_url=data.get("tracking_url_provider") or "",
            label_url=data.get("label_url") or "",
        )


def get_shippo() -> ShippoGateway:
    return ShippoGateway()
