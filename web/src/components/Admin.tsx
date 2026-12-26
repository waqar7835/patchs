"use client";

import { useEffect, useState } from "react";
import { major, minor, slugify, useList, type Run } from "@/lib/admin";
import { ApiError, STATUS_LABEL, api, post } from "@/lib/client";
import { formatPrice } from "@/lib/site";
import { Products, type Cat } from "./AdminProducts";
import { SettingsTab } from "./AdminSettings";

type Parcel = {
  number: string; status: string; currency: string; quantity: number; country: "UK" | "US"; customer_email: string; created_at: string;
  ship_to: Record<string, string> | null; carrier: string | null; tracking_number: string | null; label_url: string | null;
  payment_note: string; suggested_weight_g: number;
};
type Order = Parcel & { total: number; items: { name: string; quantity: number }[] };
type Req = Parcel & {
  type: string; width_mm: number | null; height_mm: number | null; colors: number | null; needed_by: string | null; notes: string;
  artwork_name: string | null; quote_total: number | null; quote_note: string;
};
type Tier = { min_quantity: number; percent: number };

const TABS = ["Products", "Categories", "Discounts", "Orders", "Custom requests", "Messages", "Settings"] as const;
type Tab = (typeof TABS)[number];

const addr = (a: Record<string, string> | null) => (a ? [a.name, a.line1, a.line2, a.city, a.state, a.postal_code, a.country].filter(Boolean).join(", ") : "No address yet");

export function Admin() {
  const [state, setState] = useState<"loading" | "out" | "denied" | "ok">("loading");
  const [tab, setTab] = useState<Tab>("Products");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    api<{ is_admin: boolean }>("/api/v1/auth/me")
      .then((u) => setState(u.is_admin ? "ok" : "denied"))
      .catch((e) => setState(e instanceof ApiError && e.status === 401 ? "out" : "denied"));
  }, []);

  if (state === "loading") return <p className="empty">Loading...</p>;
  if (state === "out") { window.location.href = "/sign-in?next=/admin"; return null; }
  if (state === "denied") return <p className="empty" role="alert">This page is for administrators only.</p>;

  const run: Run = async (fn, ok = "Saved.") => {
    try {
      await fn();
      // Show the change in the shop now. If this fails it still appears by itself shortly after.
      await fetch("/refresh-shop", { method: "POST" }).catch(() => {});
      setMsg({ text: ok, ok: true }); return true; } catch (e) { setMsg({ text: (e as Error).message, ok: false }); return false; }
  };

  return (
    <div className="admin">
      <div role="tablist" className="tabs" aria-label="Back office sections">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`chip${tab === t ? " chip--on" : ""}`} onClick={() => { setTab(t); setMsg(null); }}>{t}</button>
        ))}
      </div>
      {msg && <p className={`notice notice--top${msg.ok ? "" : " notice--bad"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      {tab === "Products" && <Products run={run} />}
      {tab === "Categories" && <Categories run={run} />}
      {tab === "Discounts" && <Discounts run={run} />}
      {tab === "Orders" && <Orders run={run} />}
      {tab === "Custom requests" && <Requests run={run} />}
      {tab === "Messages" && <Messages run={run} />}
      {tab === "Settings" && <SettingsTab run={run} />}
    </div>
  );
}

function Categories({ run }: { run: Run }) {
  const [rows, reload] = useList<Cat>("/api/v1/admin/categories");
  const [n, setN] = useState({ name: "", slug: "", description: "" });
  return (
    <div>
      <ul className="rows">
        {rows.map((c) => (
          <li key={c.id} className="row row--plain">
            <input className="input input--sm" aria-label={`Name of ${c.name}`} defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && run(() => api(`/api/v1/admin/categories/${c.id}`, { method: "PATCH", body: JSON.stringify({ name: e.target.value }) })).then(reload)} />
            <input className="input input--sm" aria-label={`Description of ${c.name}`} defaultValue={c.description} onBlur={(e) => e.target.value !== c.description && run(() => api(`/api/v1/admin/categories/${c.id}`, { method: "PATCH", body: JSON.stringify({ description: e.target.value }) })).then(reload)} />
            <label className="check"><input type="checkbox" checked={c.active} onChange={(e) => run(() => api(`/api/v1/admin/categories/${c.id}`, { method: "PATCH", body: JSON.stringify({ active: e.target.checked }) })).then(reload)} /> Shown</label>
            <button className="linkbtn" onClick={() => confirm(`Delete "${c.name}"? Its patches stay but lose the category.`) && run(() => api(`/api/v1/admin/categories/${c.id}`, { method: "DELETE" }), "Deleted.").then(reload)}>Delete</button>
          </li>
        ))}
      </ul>
      <h2 className="h3">Add a category</h2>
      <form className="adminform" onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api("/api/v1/admin/categories", { method: "POST", body: JSON.stringify({ ...n, sort_order: rows.length }) }), "Category added.")) { setN({ name: "", slug: "", description: "" }); reload(); }
      }}>
        <label>Name<input className="input" value={n.name} required onChange={(e) => setN({ ...n, name: e.target.value, slug: slugify(e.target.value) })} /></label>
        <label>URL slug<input className="input" value={n.slug} required onChange={(e) => setN({ ...n, slug: e.target.value })} /></label>
        <label>Short description (shown on the page, good for search)<input className="input" value={n.description} onChange={(e) => setN({ ...n, description: e.target.value })} /></label>
        <button className="btn btn--primary btn--small">Add category</button>
      </form>
    </div>
  );
}

function Discounts({ run }: { run: Run }) {
  const [tiers, setTiers] = useState<Tier[]>([]);
  useEffect(() => { api<{ tiers: Tier[] }>("/api/v1/admin/discounts").then((d) => setTiers(d.tiers)); }, []);
  return (
    <div>
      <p>Volume discount for ready-made patches, counted across the whole cart.</p>
      <ul className="rows">
        {tiers.map((t, i) => (
          <li key={i} className="row row--plain">
            <label>From <input className="input input--sm" inputMode="numeric" value={t.min_quantity} onChange={(e) => setTiers(tiers.map((x, j) => j === i ? { ...x, min_quantity: Number(e.target.value) || 0 } : x))} /> pieces</label>
            <label><input className="input input--sm" inputMode="numeric" value={t.percent} onChange={(e) => setTiers(tiers.map((x, j) => j === i ? { ...x, percent: Number(e.target.value) || 0 } : x))} /> % off</label>
            <button className="linkbtn" onClick={() => setTiers(tiers.filter((_, j) => j !== i))}>Remove</button>
          </li>
        ))}
      </ul>
      <div className="actions">
        <button className="btn btn--outline btn--small" onClick={() => setTiers([...tiers, { min_quantity: 0, percent: 0 }])}>Add tier</button>
        <button className="btn btn--primary btn--small" onClick={() => run(() => api("/api/v1/admin/discounts", { method: "PUT", body: JSON.stringify({ tiers: tiers.map((t) => [t.min_quantity, t.percent]) }) }))}>Save discounts</button>
      </div>
    </div>
  );
}

/** Buy a label through Shippo, or type in how it was posted. */
function ShipForm({ kind, row, run, reload }: { kind: "orders" | "requests"; row: Parcel; run: Run; reload: () => void }) {
  const stuck = row.status === "packing" || row.status === "shipping"; // Shippo did not confirm a label
  const [byHand, setByHand] = useState(stuck);
  const [busy, setBusy] = useState(false);
  const [weight, setWeight] = useState(String(row.suggested_weight_g));
  const [t, setT] = useState({ carrier: row.country === "UK" ? "Royal Mail" : "USPS", tracking_number: "", tracking_url: "" });
  const path = `/api/v1/admin/${kind}/${row.number}/${kind === "orders" ? "pack" : "ship"}`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); // one click, one label
    await run(() => post(path, byHand ? t : { weight_g: Number(weight) || null }), byHand ? "Marked as shipped. The customer has been emailed." : "Label bought. Print it from the link; the customer has been emailed.");
    setBusy(false);
    reload();
  }

  return (
    <form className="inline shipform" onSubmit={submit}>
      {stuck && <p className="error-text">The label was not confirmed. Look in Shippo, then enter the details here.</p>}
      {byHand ? (
        <>
          <label>Carrier<input className="input" required maxLength={60} value={t.carrier} onChange={(e) => setT({ ...t, carrier: e.target.value })} /></label>
          <label>Tracking number<input className="input" maxLength={120} value={t.tracking_number} onChange={(e) => setT({ ...t, tracking_number: e.target.value })} /></label>
          <label>Tracking link<input className="input" type="url" maxLength={500} placeholder="https://" value={t.tracking_url} onChange={(e) => setT({ ...t, tracking_url: e.target.value })} /></label>
        </>
      ) : (
        <label>Parcel weight (g)<input className="input input--sm" type="number" min={1} max={70000} required value={weight} onChange={(e) => setWeight(e.target.value)} /></label>
      )}
      <button className="btn btn--primary btn--small" disabled={busy}>{busy ? "Working..." : byHand ? "Mark as shipped" : "Buy label and ship"}</button>
      {!stuck && <button type="button" className="linkbtn" onClick={() => setByHand(!byHand)}>{byHand ? "Buy a label instead" : "Enter tracking by hand"}</button>}
    </form>
  );
}

function ParcelInfo({ row }: { row: Parcel }) {
  return (
    <>
      {row.payment_note && <span className="notice notice--bad" style={{ whiteSpace: "pre-line", margin: 0 }}>{row.payment_note}</span>}
      {row.carrier && <span>{row.carrier}{row.tracking_number && ` · tracking ${row.tracking_number}`}</span>}
      {row.label_url && <a className="linkbtn linkbtn--flush" href={row.label_url} target="_blank" rel="noopener noreferrer">Print label</a>}
    </>
  );
}

function Orders({ run }: { run: Run }) {
  const [rows, reload, error] = useList<Order>("/api/v1/admin/orders");
  if (error) return <p className="error-text" role="alert">{error}</p>;
  if (!rows.length) return <p className="empty">No paid orders yet.</p>;
  return (
    <ul className="rows">
      {rows.map((o) => (
        <li key={o.number} className="row row--plain row--wrap">
          <span><strong>{o.number}</strong> · {formatPrice(o.total, o.currency)} · {STATUS_LABEL[o.status] ?? o.status} · {o.customer_email} · {new Date(`${o.created_at}Z`).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
          <span>{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</span>
          <span className="row__date">{addr(o.ship_to)}</span>
          <ParcelInfo row={o} />
          {(o.status === "paid" || o.status === "packing") && <ShipForm key={o.status} kind="orders" row={o} run={run} reload={reload} />}
          {o.status === "packed" && <button className="btn btn--outline btn--small" onClick={() => run(() => post(`/api/v1/admin/orders/${o.number}/delivered`)).then(reload)}>Mark delivered</button>}
        </li>
      ))}
    </ul>
  );
}

function Requests({ run }: { run: Run }) {
  const [rows, reload, error] = useList<Req>("/api/v1/admin/requests");
  if (error) return <p className="error-text" role="alert">{error}</p>;
  if (!rows.length) return <p className="empty">No custom requests yet.</p>;
  const next: Record<string, [string, string]> = {
    deposit_paid: ["in_production", "Start production"],
    in_production: ["ready", "Mark finished"],
    ready: ["balance_due", "Ask for balance"],
  };
  return (
    <ul className="rows">
      {rows.map((r) => (
        <li key={r.number} className="row row--plain row--wrap">
          <span><strong>{r.number}</strong> · {r.customer_email} · {r.quantity} {r.type} · {STATUS_LABEL[r.status] ?? r.status}</span>
          <span className="row__date">{[r.width_mm && `${r.width_mm}×${r.height_mm ?? "?"} mm`, r.colors && `${r.colors} colours`, r.needed_by && `needed by ${r.needed_by}`, r.notes].filter(Boolean).join(" · ")}</span>
          {r.artwork_name && <a href={`/api/v1/admin/requests/${r.number}/artwork`}>Download {r.artwork_name}</a>}
          {(r.status === "submitted" || r.status === "quoted") && (
            <QuoteForm row={r} run={run} reload={reload} />
          )}
          {next[r.status] && <button className="btn btn--primary btn--small" onClick={() => run(() => post(`/api/v1/admin/requests/${r.number}/advance`, { to: next[r.status][0] })).then(reload)}>{next[r.status][1]}</button>}
          {r.ship_to && <span className="row__date">{addr(r.ship_to)}</span>}
          <ParcelInfo row={r} />
          {(r.status === "balance_paid" || r.status === "shipping") && <ShipForm key={r.status} kind="requests" row={r} run={run} reload={reload} />}
        </li>
      ))}
    </ul>
  );
}

function QuoteForm({ row, run, reload }: { row: Req; run: Run; reload: () => void }) {
  const [total, setTotal] = useState(major(row.quote_total));
  const [note, setNote] = useState(row.quote_note);
  const [busy, setBusy] = useState(false);
  return (
    <form className="inline" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      await run(async () => { const t = minor(total); if (!t) throw new Error("Enter the total price."); return post(`/api/v1/admin/requests/${row.number}/quote`, { total: t, note }); }, "Quote sent.");
      setBusy(false);
      reload();
    }}>
      <label>Total ({row.currency}, taxes incl.)<input className="input input--sm" inputMode="decimal" required value={total} onChange={(e) => setTotal(e.target.value)} /></label>
      <label>Message to the customer (optional)<input className="input" maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="btn btn--primary btn--small" disabled={busy}>{row.status === "quoted" ? "Update quote" : "Send quote"}</button>
    </form>
  );
}

type Msg = { id: number; name: string; email: string; whatsapp: string; message: string; handled: boolean; created_at: string };

function Messages({ run }: { run: Run }) {
  const [rows, reload] = useList<Msg>("/api/v1/admin/messages");
  if (!rows.length) return <p className="empty">No messages yet.</p>;
  return (
    <ul className="rows">
      {rows.map((m) => (
        <li key={m.id} className="row row--plain row--wrap">
          <span><strong>{m.name}</strong> · <a href={`mailto:${m.email}`}>{m.email}</a>
            {m.whatsapp && <> · <a href={`https://wa.me/${m.whatsapp.replace(/\D/g, "")}`} rel="noopener noreferrer" target="_blank">WhatsApp {m.whatsapp}</a></>}
            {" "}· {new Date(`${m.created_at}Z`).toLocaleString("en-GB")}</span>
          <span style={{ whiteSpace: "pre-wrap" }}>{m.message}</span>
          <label className="check"><input type="checkbox" checked={m.handled} onChange={(e) => run(() => api(`/api/v1/admin/messages/${m.id}`, { method: "PATCH", body: JSON.stringify({ handled: e.target.checked }) })).then(reload)} /> Handled</label>
        </li>
      ))}
    </ul>
  );
}
