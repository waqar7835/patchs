"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, STATUS_LABEL, api, post } from "@/lib/client";

type Cat = { id: number; slug: string; name: string; description: string; sort_order: number; active: boolean };
type Prod = {
  id: number; slug: string; name: string; type: string; image: string; price_gbp: number | null;
  price_usd: number | null; active: boolean; category_id: number | null; stock: Record<string, number>;
};
type Order = { number: string; status: string; currency: string; total: number; quantity: number; ship_to: Record<string, string> | null; tracking_number: string | null };
type Req = {
  number: string; status: string; currency: string; type: string; quantity: number; width_mm: number | null; height_mm: number | null;
  colors: number | null; notes: string; artwork_name: string | null; quote_total: number | null; customer_email: string;
  ship_to: Record<string, string> | null; tracking_number: string | null;
};
type Tier = { min_quantity: number; percent: number };

const TABS = ["Products", "Categories", "Discounts", "Orders", "Custom requests", "Messages"] as const;
type Tab = (typeof TABS)[number];

const major = (n: number | null) => (n == null ? "" : (n / 100).toFixed(2));
const minor = (s: string) => (s.trim() === "" ? null : Math.round(Number(s) * 100));
const addr = (a: Record<string, string> | null) => (a ? [a.name, a.line1, a.line2, a.city, a.postal_code, a.country].filter(Boolean).join(", ") : "No address yet");

export function Admin() {
  const [state, setState] = useState<"loading" | "out" | "denied" | "ok">("loading");
  const [tab, setTab] = useState<Tab>("Products");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api<{ is_admin: boolean }>("/api/v1/auth/me")
      .then((u) => setState(u.is_admin ? "ok" : "denied"))
      .catch((e) => setState(e instanceof ApiError && e.status === 401 ? "out" : "denied"));
  }, []);

  if (state === "loading") return <p className="empty">Loading...</p>;
  if (state === "out") { window.location.href = "/sign-in?next=/admin"; return null; }
  if (state === "denied") return <p className="empty" role="alert">This page is for administrators only.</p>;

  const run = async (fn: () => Promise<unknown>, ok = "Saved.") => {
    try { await fn(); setMsg(ok); return true; } catch (e) { setMsg((e as Error).message); return false; }
  };

  return (
    <div className="admin">
      <div role="tablist" className="tabs" aria-label="Back office sections">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`chip${tab === t ? " chip--on" : ""}`} onClick={() => { setTab(t); setMsg(""); }}>{t}</button>
        ))}
      </div>
      {msg && <p className="notice" role="status">{msg}</p>}
      {tab === "Products" && <Products run={run} />}
      {tab === "Categories" && <Categories run={run} />}
      {tab === "Discounts" && <Discounts run={run} />}
      {tab === "Orders" && <Orders run={run} />}
      {tab === "Custom requests" && <Requests run={run} />}
      {tab === "Messages" && <Messages run={run} />}
    </div>
  );
}

type Run = (fn: () => Promise<unknown>, ok?: string) => Promise<boolean>;

function useList<T>(path: string) {
  const [rows, setRows] = useState<T[]>([]);
  const reload = useCallback(() => { api<T[]>(path).then(setRows).catch(() => setRows([])); }, [path]);
  useEffect(reload, [reload]);
  return [rows, reload] as const;
}

function Products({ run }: { run: Run }) {
  const [rows, reload] = useList<Prod>("/api/v1/admin/products");
  const [cats] = useList<Cat>("/api/v1/admin/categories");
  const [n, setN] = useState({ slug: "", name: "", type: "embroidered", image: "/images/prod1.jpg", gbp: "", usd: "", category: "" });

  return (
    <div>
      <div className="tablewrap">
        <table className="table">
          <caption className="sr-only">Ready-made products</caption>
          <thead><tr><th>Name</th><th>Category</th><th>Price £</th><th>Price $</th><th>Stock UK</th><th>Stock US</th><th>On sale</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>{p.name}<br /><small>{p.type}</small></td>
                <td>
                  <select aria-label={`Category for ${p.name}`} value={p.category_id ?? ""} onChange={(e) => run(() => api(`/api/v1/admin/products/${p.id}`, { method: "PATCH", body: JSON.stringify({ category_id: e.target.value ? Number(e.target.value) : null }) })).then(reload)}>
                    <option value="">None</option>
                    {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </td>
                {(["price_gbp", "price_usd"] as const).map((k) => (
                  <td key={k}>
                    <input className="input input--sm" aria-label={`${k} for ${p.name}`} inputMode="decimal" defaultValue={major(p[k])}
                      onBlur={(e) => { const v = minor(e.target.value); if (v !== p[k] && v !== null) run(() => api(`/api/v1/admin/products/${p.id}`, { method: "PATCH", body: JSON.stringify({ [k]: v }) })).then(reload); }} />
                  </td>
                ))}
                {(["UK", "US"] as const).map((c) => (
                  <td key={c}>
                    <input className="input input--sm" aria-label={`${c} stock for ${p.name}`} inputMode="numeric" defaultValue={p.stock[c]}
                      onBlur={(e) => { const q = Number(e.target.value); if (Number.isInteger(q) && q >= 0 && q !== p.stock[c]) run(() => api(`/api/v1/admin/products/${p.id}/stock`, { method: "PUT", body: JSON.stringify({ country: c, quantity: q }) })).then(reload); }} />
                  </td>
                ))}
                <td><input type="checkbox" aria-label={`${p.name} on sale`} checked={p.active} onChange={(e) => run(() => api(`/api/v1/admin/products/${p.id}`, { method: "PATCH", body: JSON.stringify({ active: e.target.checked }) })).then(reload)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="form-note" style={{ textAlign: "left" }}>Prices include taxes. Edit a price or stock number and click away to save. A patch shows in a country only when its stock there is above 0 and it has a price.</p>

      <h2 className="h3">Add a patch</h2>
      <form className="adminform" onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(() => api("/api/v1/admin/products", { method: "POST", body: JSON.stringify({ slug: n.slug, name: n.name, type: n.type, image: n.image, price_gbp: minor(n.gbp), price_usd: minor(n.usd), category_id: n.category ? Number(n.category) : null }) }), "Patch added. Set its stock to put it on sale.");
        if (ok) { setN({ ...n, slug: "", name: "", gbp: "", usd: "" }); reload(); }
      }}>
        <label>Name<input className="input" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })} required /></label>
        <label>URL slug<input className="input" value={n.slug} onChange={(e) => setN({ ...n, slug: e.target.value })} required /></label>
        <label>Type<select value={n.type} onChange={(e) => setN({ ...n, type: e.target.value })}><option value="embroidered">Embroidered</option><option value="dtf">DTF</option></select></label>
        <label>Category<select value={n.category} onChange={(e) => setN({ ...n, category: e.target.value })}><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Image path<input className="input" value={n.image} onChange={(e) => setN({ ...n, image: e.target.value })} required /></label>
        <label>Price £<input className="input" inputMode="decimal" value={n.gbp} onChange={(e) => setN({ ...n, gbp: e.target.value })} /></label>
        <label>Price $<input className="input" inputMode="decimal" value={n.usd} onChange={(e) => setN({ ...n, usd: e.target.value })} /></label>
        <button className="btn btn--primary btn--small">Add patch</button>
      </form>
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
        <label>Name<input className="input" value={n.name} required onChange={(e) => setN({ ...n, name: e.target.value, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })} /></label>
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

function Orders({ run }: { run: Run }) {
  const [rows, reload] = useList<Order>("/api/v1/admin/orders");
  if (!rows.length) return <p className="empty">No paid orders yet.</p>;
  return (
    <ul className="rows">
      {rows.map((o) => (
        <li key={o.number} className="row row--plain row--wrap">
          <span><strong>{o.number}</strong> · {o.quantity} patches · {STATUS_LABEL[o.status] ?? o.status}</span>
          <span className="row__date">{addr(o.ship_to)}</span>
          {o.status === "paid" && <button className="btn btn--primary btn--small" onClick={() => run(() => post(`/api/v1/admin/orders/${o.number}/pack`), "Packed. Label bought and the customer emailed.").then(reload)}>Mark packed and buy label</button>}
          {o.status === "packed" && <button className="btn btn--outline btn--small" onClick={() => run(() => post(`/api/v1/admin/orders/${o.number}/delivered`)).then(reload)}>Mark delivered</button>}
          {o.tracking_number && <span>Tracking {o.tracking_number}</span>}
        </li>
      ))}
    </ul>
  );
}

function Requests({ run }: { run: Run }) {
  const [rows, reload] = useList<Req>("/api/v1/admin/requests");
  const [price, setPrice] = useState<Record<string, string>>({});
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
          <span className="row__date">{[r.width_mm && `${r.width_mm}×${r.height_mm ?? "?"} mm`, r.colors && `${r.colors} colours`, r.notes].filter(Boolean).join(" · ")}</span>
          {r.artwork_name && <a href={`/api/v1/admin/requests/${r.number}/artwork`}>Download {r.artwork_name}</a>}
          {(r.status === "submitted" || r.status === "quoted") && (
            <form className="inline" onSubmit={(e) => { e.preventDefault(); const t = minor(price[r.number] ?? ""); if (t) run(() => post(`/api/v1/admin/requests/${r.number}/quote`, { total: t }), "Quote sent.").then(reload); }}>
              <label>Total ({r.currency}, taxes incl.) <input className="input input--sm" inputMode="decimal" value={price[r.number] ?? major(r.quote_total)} onChange={(e) => setPrice({ ...price, [r.number]: e.target.value })} /></label>
              <button className="btn btn--primary btn--small">{r.status === "quoted" ? "Update quote" : "Send quote"}</button>
            </form>
          )}
          {next[r.status] && <button className="btn btn--primary btn--small" onClick={() => run(() => post(`/api/v1/admin/requests/${r.number}/advance`, { to: next[r.status][0] })).then(reload)}>{next[r.status][1]}</button>}
          {r.status === "balance_paid" && (<><span className="row__date">{addr(r.ship_to)}</span><button className="btn btn--primary btn--small" onClick={() => run(() => post(`/api/v1/admin/requests/${r.number}/ship`), "Shipped. Label bought and the customer emailed.").then(reload)}>Buy label and ship</button></>)}
          {r.tracking_number && <span>Tracking {r.tracking_number}</span>}
        </li>
      ))}
    </ul>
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
            {" "}· {new Date(m.created_at).toLocaleString("en-GB")}</span>
          <span style={{ whiteSpace: "pre-wrap" }}>{m.message}</span>
          <label className="check"><input type="checkbox" checked={m.handled} onChange={(e) => run(() => api(`/api/v1/admin/messages/${m.id}`, { method: "PATCH", body: JSON.stringify({ handled: e.target.checked }) })).then(reload)} /> Handled</label>
        </li>
      ))}
    </ul>
  );
}
