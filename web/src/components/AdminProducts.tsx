"use client";

import Link from "next/link";
import { useState } from "react";
import { major, minor, send, slugify, useList, whole, type Run } from "@/lib/admin";
import { Pic } from "./Pic";
import { PictureField } from "./PictureField";

export type Cat = { id: number; slug: string; name: string; description: string; sort_order: number; active: boolean };
type Prod = {
  id: number; slug: string; name: string; type: string; image: string; description: string;
  price_gbp: number | null; price_usd: number | null; sell_uk: boolean; sell_us: boolean; featured: boolean;
  active: boolean; category_id: number | null; stock: { UK: number; US: number };
};

const BLANK = {
  slug: "", name: "", type: "embroidered", image: "", description: "", gbp: "", usd: "", uk: true, us: true,
  stockUk: "0", stockUs: "0", featured: false, active: true, category: "",
};
type Draft = typeof BLANK;

const toDraft = (p: Prod): Draft => ({
  slug: p.slug, name: p.name, type: p.type, image: p.image, description: p.description,
  gbp: major(p.price_gbp), usd: major(p.price_usd), uk: p.sell_uk, us: p.sell_us,
  stockUk: String(p.stock.UK), stockUs: String(p.stock.US), featured: p.featured, active: p.active,
  category: p.category_id ? String(p.category_id) : "",
});

/** Why customers in a country cannot buy it, or "" when they can. */
function problem(p: Prod, c: "UK" | "US"): string {
  if (!p.active) return "Hidden";
  if (!(c === "UK" ? p.sell_uk : p.sell_us)) return "Not sold here";
  if ((c === "UK" ? p.price_gbp : p.price_usd) === null) return "Needs a price";
  return p.stock[c] > 0 ? "" : "Out of stock";
}

export function Products({ run }: { run: Run }) {
  const [rows, reload, error] = useList<Prod>("/api/v1/admin/products");
  const [cats] = useList<Cat>("/api/v1/admin/categories");
  const [editing, setEditing] = useState<Prod | "new" | null>(null);

  if (editing) {
    return (
      <ProductForm
        key={editing === "new" ? "new" : editing.id} product={editing === "new" ? null : editing} cats={cats} run={run}
        onDone={() => { setEditing(null); reload(); }} onCancel={() => setEditing(null)}
      />
    );
  }
  const toggle = (p: Prod, body: Partial<Prod>) => run(() => send("PATCH", `/api/v1/admin/products/${p.id}`, body)).then(reload);

  return (
    <div>
      <div className="actions" style={{ margin: "0 0 18px" }}>
        <button type="button" className="btn btn--primary btn--small" onClick={() => setEditing("new")}>Add a patch</button>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      {!rows.length && !error ? <p className="empty">No patches yet. Add your first one.</p> : (
        <div className="tablewrap">
          <table className="table">
            <caption className="sr-only">Ready-made products</caption>
            <thead><tr><th>Patch</th><th>UK</th><th>USA</th><th>Home page</th><th>Shown in shop</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="cellpatch">
                      <Pic src={p.image} alt="" width={48} height={55} />
                      <span><strong>{p.name}</strong><br /><small>{p.type === "dtf" ? "DTF" : "Embroidered"}{p.category_id ? ` · ${cats.find((c) => c.id === p.category_id)?.name ?? ""}` : ""}</small></span>
                    </span>
                  </td>
                  {(["UK", "US"] as const).map((c) => {
                    const why = problem(p, c);
                    const price = c === "UK" ? p.price_gbp : p.price_usd;
                    return (
                      <td key={c}>
                        {why ? <span className="state state--off">{why}</span> : <span className="state state--on">On sale</span>}
                        {price !== null && <><br /><small>{c === "UK" ? "£" : "$"}{major(price)} · {p.stock[c]} in stock</small></>}
                      </td>
                    );
                  })}
                  <td><input type="checkbox" aria-label={`Promote ${p.name} on the home page`} checked={p.featured} onChange={(e) => toggle(p, { featured: e.target.checked })} /></td>
                  <td><input type="checkbox" aria-label={`Show ${p.name} in the shop`} checked={p.active} onChange={(e) => toggle(p, { active: e.target.checked })} /></td>
                  <td className="nowrap">
                    <button type="button" className="linkbtn linkbtn--flush" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>Edit</button>
                    {p.active && <Link className="linkbtn" href={`/ready-made/${p.slug}`} target="_blank" aria-label={`View ${p.name} in the shop`}>View</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint">If no patch is promoted, the home page shows the newest ones.</p>
    </div>
  );
}

function ProductForm({ product, cats, run, onDone, onCancel }: {
  product: Prod | null; cats: Cat[]; run: Run; onDone: () => void; onCancel: () => void;
}) {
  const [d, setD] = useState<Draft>(product ? toDraft(product) : BLANK);
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<Draft>) => setD((old) => ({ ...old, ...change }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await run(async () => {
      if (!d.image) throw new Error("Add a picture of the patch first.");
      const fields = {
        name: d.name, type: d.type, image: d.image, description: d.description,
        price_gbp: minor(d.gbp), price_usd: minor(d.usd), sell_uk: d.uk, sell_us: d.us,
        featured: d.featured, active: d.active, category_id: d.category ? Number(d.category) : null,
      };
      const stock = { UK: whole(d.stockUk, "UK stock"), US: whole(d.stockUs, "USA stock") };
      if (!product) {
        await send("POST", "/api/v1/admin/products", { ...fields, slug: d.slug, stock_uk: stock.UK, stock_us: stock.US });
        return;
      }
      await send("PATCH", `/api/v1/admin/products/${product.id}`, fields);
      // Stock goes down by itself when patches sell, so only send a number that was really changed here.
      for (const c of ["UK", "US"] as const) {
        if (stock[c] !== product.stock[c]) await send("PUT", `/api/v1/admin/products/${product.id}/stock`, { country: c, quantity: stock[c] });
      }
    }, product ? "Patch saved." : "Patch added.");
    setBusy(false);
    if (ok) onDone();
  }

  return (
    <form className="card editor" onSubmit={save}>
      <h2 className="h3" style={{ marginTop: 0 }}>{product ? `Edit ${product.name}` : "Add a patch"}</h2>

      <PictureField label="Picture" hint="PNG, JPG or WebP, up to 10 MB. A sharp photo of at least 800 pixels looks best." kind="product" value={d.image} onChange={(image) => set({ image })} />

      <div className="adminform">
        <label>Name
          <input className="input" value={d.name} required maxLength={120} onChange={(e) => set(product ? { name: e.target.value } : { name: e.target.value, slug: slugify(e.target.value) })} />
        </label>
        <label>Page address
          <input className="input" value={d.slug} required disabled={Boolean(product)} pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, numbers and dashes" onChange={(e) => set({ slug: e.target.value })} />
        </label>
        <label>Type
          <select value={d.type} onChange={(e) => set({ type: e.target.value })}><option value="embroidered">Embroidered</option><option value="dtf">DTF</option></select>
        </label>
        <label>Category
          <select value={d.category} onChange={(e) => set({ category: e.target.value })}><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
      </div>
      <p className="hint">/ready-made/{d.slug || "..."}{product && " (fixed, so links and search results keep working)"}</p>

      <label className="field-label">Description
        <textarea className="textarea" value={d.description} maxLength={5000} onChange={(e) => set({ description: e.target.value })} placeholder="Size, backing (iron-on or sew-on), colours, what it suits..." />
      </label>
      <p className="hint">Shown on the patch page and in search results. The first 150 characters matter most.</p>

      <div className="grid-2">
        {([["uk", "gbp", "stockUk", "Sell in the UK", "£"], ["us", "usd", "stockUs", "Sell in the USA", "$"]] as const).map(([on, price, stock, label, sign]) => (
          <fieldset key={on} className="market">
            <legend><label className="check"><input type="checkbox" checked={d[on]} onChange={(e) => set({ [on]: e.target.checked })} /> {label}</label></legend>
            <label>Price {sign} (taxes included)
              <input className="input" inputMode="decimal" value={d[price]} required={d[on]} disabled={!d[on]} placeholder="4.99" onChange={(e) => set({ [price]: e.target.value })} />
            </label>
            <label>Stock
              <input className="input" inputMode="numeric" value={d[stock]} disabled={!d[on]} onChange={(e) => set({ [stock]: e.target.value })} />
            </label>
          </fieldset>
        ))}
      </div>

      <div className="checks">
        <label className="check"><input type="checkbox" checked={d.featured} onChange={(e) => set({ featured: e.target.checked })} /> Promote on the home page</label>
        <label className="check"><input type="checkbox" checked={d.active} onChange={(e) => set({ active: e.target.checked })} /> Show in the shop</label>
      </div>
      <div className="actions">
        <button className="btn btn--primary btn--small" disabled={busy}>{busy ? "Saving..." : product ? "Save changes" : "Add patch"}</button>
        <button type="button" className="btn btn--outline btn--small" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
