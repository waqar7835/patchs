"use client";

import { useEffect, useState } from "react";
import { major, minor, send, whole, type Run } from "@/lib/admin";
import { api, post } from "@/lib/client";
import { DEFAULT_ICON, DEFAULT_LOGO } from "@/lib/site";
import { PictureField } from "./PictureField";

type From = { name: string; street1: string; street2: string; city: string; state: string; zip: string; email: string; phone: string };
type Settings = {
  trading_name: string; legal_name: string; address: string; company_number: string; vat_number: string;
  contact_email: string; phone: string; whatsapp: string; notify_emails: string; logo: string; icon: string;
  returns_policy: string; retention_policy: string;
  shipping_uk_minor: number; shipping_us_minor: number;
  ready_min_days: number; ready_max_days: number; custom_min_qty: number; custom_min_days: number; custom_max_days: number;
  deposit_percent: number; patch_weight_g: number; packaging_weight_g: number;
  parcel_length_cm: number; parcel_width_cm: number; parcel_height_cm: number;
  ship_from_uk: From; ship_from_us: From;
};
type Status = { email: boolean; stripe: boolean; stripe_test_mode: boolean; stripe_webhook: boolean; shippo: boolean; google: boolean; notify: string[] };

const NUMBERS = [
  ["ready_min_days", "Ready-made ships in, from (days)"], ["ready_max_days", "Ready-made ships in, to (days)"],
  ["custom_min_qty", "Custom minimum pieces"], ["deposit_percent", "Custom deposit (%)"],
  ["custom_min_days", "Custom production, from (days)"], ["custom_max_days", "Custom production, to (days)"],
] as const;
const PARCEL = [
  ["patch_weight_g", "Weight of one patch (g)"], ["packaging_weight_g", "Packaging weight (g)"],
  ["parcel_length_cm", "Parcel length (cm)"], ["parcel_width_cm", "Parcel width (cm)"], ["parcel_height_cm", "Parcel height (cm)"],
] as const;
const FROM = [
  ["name", "Name"], ["street1", "Street"], ["street2", "Street, line 2"], ["city", "City"],
  ["state", "County or state"], ["zip", "Postcode or ZIP"], ["email", "Email"], ["phone", "Phone"],
] as const;
type NumberKey = (typeof NUMBERS)[number][0] | (typeof PARCEL)[number][0];

export function SettingsTab({ run }: { run: Run }) {
  const [s, setS] = useState<Settings | null>(null);
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (v: Settings) => {
    setS(v);
    const n: Record<string, string> = { ship_uk: major(v.shipping_uk_minor), ship_us: major(v.shipping_us_minor) };
    for (const [k] of [...NUMBERS, ...PARCEL]) n[k] = String(v[k]);
    setNumbers(n);
  };
  const loadStatus = () => api<Status>("/api/v1/admin/status").then(setStatus).catch(() => setStatus(null));
  useEffect(() => {
    api<Settings>("/api/v1/admin/settings").then(show).catch((e: Error) => setError(e.message));
    loadStatus();
  }, []);

  if (error) return <p className="error-text" role="alert">{error}</p>;
  if (!s) return <p className="empty">Loading...</p>;

  const set = (change: Partial<Settings>) => setS({ ...s, ...change });
  const text = (key: "trading_name" | "legal_name" | "company_number" | "vat_number" | "contact_email" | "phone" | "whatsapp" | "notify_emails", label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label key={key}>{label}<input className="input" value={s[key]} onChange={(e) => set({ [key]: e.target.value })} {...extra} /></label>
  );
  const number = (key: string, label: string) => (
    <label key={key}>{label}<input className="input" inputMode="decimal" required value={numbers[key] ?? ""} onChange={(e) => setNumbers({ ...numbers, [key]: e.target.value })} /></label>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await run(async () => {
      const body = { ...s! };
      for (const [k, label] of [...NUMBERS, ...PARCEL]) {
        const decimals = k.startsWith("parcel_") && /^\d+(\.\d+)?$/.test(numbers[k].trim());
        body[k as NumberKey] = decimals ? Number(numbers[k]) : whole(numbers[k], label);
      }
      const uk = minor(numbers.ship_uk, "UK shipping price");
      const us = minor(numbers.ship_us, "USA shipping price");
      if (uk === null || us === null) throw new Error("Enter both shipping prices (0 for free shipping).");
      body.shipping_uk_minor = uk;
      body.shipping_us_minor = us;
      show(await send<Settings>("PUT", "/api/v1/admin/settings", body));
    }, "Settings saved. They are live on the website.");
    setBusy(false);
    if (ok) loadStatus();
  }

  return (
    <div>
      <StatusCard status={status} run={run} />
      <form className="editor" onSubmit={save}>
        <section className="card">
          <h2 className="h3" style={{ marginTop: 0 }}>Brand</h2>
          <div className="adminform">{text("trading_name", "Business name", { required: true, maxLength: 80 })}</div>
          <PictureField label="Logo" hint="PNG, JPG or WebP. Used in the website header and in every email. Emails show it on a cream background." kind="logo" value={s.logo || DEFAULT_LOGO} onChange={(logo) => set({ logo })} onClear={s.logo ? () => set({ logo: "" }) : undefined} clearLabel="Use the original logo" />
          <PictureField label="Browser icon" hint="A square picture, at least 256 pixels. Browsers can keep showing the old icon for a while." kind="icon" value={s.icon || DEFAULT_ICON} onChange={(icon) => set({ icon })} onClear={s.icon ? () => set({ icon: "" }) : undefined} clearLabel="Use the original icon" />
        </section>

        <section className="card">
          <h2 className="h3" style={{ marginTop: 0 }}>Business details</h2>
          <p className="hint">Shown in the footer, the Terms and Privacy pages, the contact page and emails. Empty ones are left out.</p>
          <div className="adminform">
            {text("legal_name", "Registered business name")}
            {text("company_number", "Company number")}
            {text("vat_number", "VAT number")}
            {text("contact_email", "Public email", { type: "email" })}
            {text("phone", "Phone")}
            {text("whatsapp", "WhatsApp (with country code)")}
          </div>
          <label className="field-label">Business address
            <textarea className="textarea textarea--short" value={s.address} maxLength={400} onChange={(e) => set({ address: e.target.value })} />
          </label>
          <div className="adminform">{text("notify_emails", "Send order and message alerts to (separate with commas)")}</div>
        </section>

        <section className="card">
          <h2 className="h3" style={{ marginTop: 0 }}>Selling rules</h2>
          <div className="adminform">
            {number("ship_uk", "UK shipping (£)")}
            {number("ship_us", "USA shipping ($)")}
            {NUMBERS.map(([k, label]) => number(k, label))}
          </div>
        </section>

        <section className="card">
          <h2 className="h3" style={{ marginTop: 0 }}>Terms and Privacy</h2>
          <label className="field-label">Returns, cancellations and faults
            <textarea className="textarea" value={s.returns_policy} maxLength={8000} onChange={(e) => set({ returns_policy: e.target.value })} placeholder="Your returns policy. Leave an empty line between paragraphs." />
          </label>
          <label className="field-label">How long you keep personal data
            <textarea className="textarea textarea--short" value={s.retention_policy} maxLength={4000} onChange={(e) => set({ retention_policy: e.target.value })} />
          </label>
        </section>

        <section className="card">
          <h2 className="h3" style={{ marginTop: 0 }}>Shipping labels</h2>
          <p className="hint">Orders are posted from the address in the customer&apos;s own country. These are never shown on the website.</p>
          {([["ship_from_uk", "Post from, UK"], ["ship_from_us", "Post from, USA"]] as const).map(([key, title]) => (
            <fieldset key={key} className="market">
              <legend>{title}</legend>
              <div className="adminform">
                {FROM.map(([f, label]) => (
                  <label key={f}>{label}<input className="input" value={s[key][f]} onChange={(e) => set({ [key]: { ...s[key], [f]: e.target.value } })} /></label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="adminform">{PARCEL.map(([k, label]) => number(k, label))}</div>
        </section>

        <div className="savebar"><button className="btn btn--primary" disabled={busy}>{busy ? "Saving..." : "Save settings"}</button></div>
      </form>
    </div>
  );
}

function StatusCard({ status, run }: { status: Status | null; run: Run }) {
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  const rows: [string, boolean, string][] = [
    ["Email", status.email, status.email ? "Ready" : "Not set up: customers cannot get sign-in codes"],
    ["Card payments (Stripe)", status.stripe && status.stripe_webhook,
      !status.stripe ? "Not set up: customers cannot pay" : !status.stripe_webhook ? "Webhook secret missing: paid orders will not appear" : status.stripe_test_mode ? "TEST mode: no real money is taken" : "Live"],
    ["Shipping labels (Shippo)", status.shippo, status.shippo ? "Ready" : "Not set up: enter tracking by hand"],
    ["Google sign-in", status.google, status.google ? "Ready" : "Off (optional)"],
  ];
  return (
    <section className="card" style={{ marginBottom: 20 }}>
      <h2 className="h3" style={{ marginTop: 0 }}>Connected services</h2>
      <ul className="statuslist">
        {rows.map(([name, ok, note]) => <li key={name}><strong>{name}</strong> <span className={`state ${ok ? "state--on" : "state--off"}`}>{note}</span></li>)}
      </ul>
      <p className="hint">Secret keys are kept in the .env file on the server, not here. Alerts go to: {status.notify.join(", ") || "nobody yet"}.</p>
      <button type="button" className="btn btn--outline btn--small" disabled={busy || !status.email} onClick={async () => {
        setBusy(true);
        await run(() => post("/api/v1/admin/test-email"), "Test email sent to your own address.");
        setBusy(false);
      }}>{busy ? "Sending..." : "Send me a test email"}</button>
    </section>
  );
}
