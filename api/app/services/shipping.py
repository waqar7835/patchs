"""Shippo wrapper: buys a Royal Mail (UK) or USPS (US) label for a parcel."""

from dataclasses import dataclass

import httpx

from app.core.config import get_settings

API = "https://api.goshippo.com"
CARRIERS = {"UK": "royal_mail", "US": "usps"}


class ShippingError(RuntimeError):
    pass


@dataclass
class Label:
    carrier: str
    tracking_number: str
    tracking_url: str
    label_url: str


class ShippoGateway:
    def buy_label(self, *, country: str, ship_to: dict) -> Label:
        s = get_settings()
        if not s.shippo_api_key:
            raise ShippingError("Shippo is not configured yet.")
        if not s.ship_from_street1:
            raise ShippingError("Ship-from address is not configured yet.")
        headers = {"Authorization": f"ShippoToken {s.shippo_api_key}"}
        sender = {
            "name": s.ship_from_name,
            "street1": s.ship_from_street1,
            "city": s.ship_from_city,
            "zip": s.ship_from_zip,
            "country": "GB" if country == "UK" else "US",
            "email": s.ship_from_email,
            "phone": s.ship_from_phone,
        }
        recipient = {
            "name": ship_to.get("name") or "Customer",
            "street1": ship_to.get("line1", ""),
            "street2": ship_to.get("line2", ""),
            "city": ship_to.get("city", ""),
            "state": ship_to.get("state", ""),
            "zip": ship_to.get("postal_code", ""),
            "country": ship_to.get("country", ""),
        }
        parcel = {
            "length": s.parcel_length_cm,
            "width": s.parcel_width_cm,
            "height": s.parcel_height_cm,
            "distance_unit": "cm",
            "weight": s.parcel_weight_g,
            "mass_unit": "g",
        }
        try:
            with httpx.Client(timeout=30, headers=headers) as c:
                shipment = c.post(
                    f"{API}/shipments/",
                    json={"address_from": sender, "address_to": recipient, "parcels": [parcel], "async": False},
                )
                shipment.raise_for_status()
                rates = shipment.json().get("rates", [])
                wanted = CARRIERS[country]
                preferred = [r for r in rates if wanted in (r.get("provider", "").lower().replace(" ", "_"),)]
                pool = preferred or rates
                if not pool:
                    raise ShippingError("No shipping rates were returned for this address.")
                rate = min(pool, key=lambda r: float(r["amount"]))
                tx = c.post(
                    f"{API}/transactions/",
                    json={"rate": rate["object_id"], "label_file_type": "PDF", "async": False},
                )
                tx.raise_for_status()
                data = tx.json()
        except httpx.HTTPError as exc:
            raise ShippingError(f"Shippo request failed: {exc}") from exc
        if data.get("status") != "SUCCESS":
            raise ShippingError("Shippo could not create the label.")
        return Label(
            carrier=rate.get("provider", wanted),
            tracking_number=data.get("tracking_number", ""),
            tracking_url=data.get("tracking_url_provider", ""),
            label_url=data.get("label_url", ""),
        )


def get_shippo() -> ShippoGateway:
    return ShippoGateway()
