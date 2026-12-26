"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, STATUS_LABEL, api, clearCart, post } from "@/lib/client";
import { formatPrice } from "@/lib/site";

type Item = { name: string; unit_price: number; quantity: number };
type Data = {
  number: string; status: string; currency: string; carrier: string | null;
  tracking_number: string | null; tracking_url: string | null; created_at: string;
  // order
  items?: Item[]; subtotal?: number; discount_percent?: number; discount?: number; shipping?: number; total?: number;
  // custom request
  type?: string; quantity?: number; width_mm?: number | null; height_mm?: number | null; colors?: number | null;
  notes?: string; artwork_name?: string | null; quote_total?: number | null; quote_note?: string;
  deposit?: number | null; balance?: number | null;
};

const REQUEST_STEPS = ["submitted", "quoted", "approved", "deposit_paid", "in_production", "ready", "balance_due", "balance_paid", "shipped"];

export function Detail({ kind, number }: { kind: "orders" | "requests"; number: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Data>(`/api/v1/${kind}/${number}`).then(setD).catch((e: Error) => {
      if (e instanceof ApiError && e.status === 401) window.location.href = `/sign-in?next=/account/${kind}/${number}`;
      else setError(e.message);
    });
  }, [kind, number]);
  useEffect(load, [load]);

  // Back from a successful payment: empty the cart it paid for (once, then tidy the address).
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.get("paid")) return;
    setPaid(true);
    if (q.get("cart")) clearCart();
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // Stripe confirms the payment to our server a moment later, so look again until it has.
  const waiting = paid && d !== null && ["pending_payment", "approved", "balance_due"].includes(d.status);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(load, 3000);
    const stop = setTimeout(() => clearInterval(t), 120000);
    return () => { clearInterval(t); clearTimeout(stop); };
  }, [waiting, load]);

  async function pay(path: string) {
    setBusy(true);
    setError("");
    try {
      const r = await post<{ checkout_url: string }>(`/api/v1/requests/${number}/${path}`);
      window.location.href = r.checkout_url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (error && !d) return <p className="empty" role="alert">{error}</p>;
  if (!d) return <p className="empty">Loading...</p>;
  const money = (n: number | null | undefined) => (n == null ? "" : formatPrice(n, d.currency));

  return (
    <div className="detail">
      <p className="overview__who"><Link href="/account">← All orders</Link></p>
      <h2 className="h3">{number} · {STATUS_LABEL[d.status] ?? d.status}</h2>
      {paid && <p className="notice" role="status">{waiting ? "Thank you. Your payment is being confirmed, this page updates in a moment." : "Thank you, we have your payment. A confirmation email is on its way."}</p>}

      {kind === "requests" && d.status !== "cancelled" && (
        <ol className="timeline" aria-label="Progress">
          {REQUEST_STEPS.map((s, i) => {
            const at = REQUEST_STEPS.indexOf(d.status === "shipping" ? "balance_paid" : d.status);
            return <li key={s} className={i < at ? "done" : i === at ? "now" : ""}>{STATUS_LABEL[s]}</li>;
          })}
        </ol>
      )}

      {kind === "orders" && (
        <div className="card">
          <ul className="rows">
            {d.items?.map((i) => (
              <li key={i.name} className="row row--plain"><span>{i.name} × {i.quantity}</span><span>{money(i.unit_price * i.quantity)}</span></li>
            ))}
          </ul>
          <dl className="cart__sum" style={{ marginTop: 14 }}>
            <div><dt>Discount ({d.discount_percent}% off)</dt><dd>−{money(d.discount)}</dd></div>
            <div><dt>Shipping</dt><dd>{money(d.shipping)}</dd></div>
            <div className="cart__total"><dt>Total (taxes included)</dt><dd>{money(d.total)}</dd></div>
          </dl>
        </div>
      )}

      {kind === "requests" && (
        <div className="card">
          <p><strong>{d.quantity}</strong> {d.type === "dtf" ? "DTF" : "embroidered"} patches
            {d.width_mm ? ` · ${d.width_mm} × ${d.height_mm ?? "?"} mm` : ""}{d.colors ? ` · ${d.colors} colours` : ""}</p>
          {d.artwork_name && <p>Artwork: {d.artwork_name}</p>}
          {d.notes && <p>Notes: {d.notes}</p>}
          {d.quote_total ? (
            <dl className="cart__sum" style={{ marginTop: 14 }}>
              <div><dt>Quote (taxes included)</dt><dd>{money(d.quote_total)}</dd></div>
              <div><dt>Deposit</dt><dd>{money(d.deposit)}</dd></div>
              <div><dt>Balance before shipping</dt><dd>{money(d.balance)}</dd></div>
            </dl>
          ) : <p style={{ marginTop: 10 }}>We are preparing your quote. We will email you when it is ready.</p>}
          {d.quote_note && <p style={{ marginTop: 10 }}>{d.quote_note}</p>}

          <div className="actions">
            {(d.status === "quoted" || d.status === "approved") && !waiting && (
              <button className="btn btn--primary" disabled={busy} onClick={() => pay("approve")}>
                Approve quote and pay {money(d.deposit)} deposit
              </button>
            )}
            {d.status === "balance_due" && !waiting && (
              <button className="btn btn--primary" disabled={busy} onClick={() => pay("pay-balance")}>
                Pay balance {money(d.balance)}
              </button>
            )}
            {["submitted", "quoted", "approved"].includes(d.status) && !waiting && (
              <button className="btn btn--outline" disabled={busy} onClick={async () => {
                if (!confirm("Cancel this request?")) return;
                try { await post(`/api/v1/requests/${number}/cancel`); load(); } catch (e) { setError((e as Error).message); }
              }}>Cancel request</button>
            )}
          </div>
        </div>
      )}

      {d.carrier && (
        <div className="card" style={{ marginTop: 16 }}>
          <p><strong>Tracking</strong> ({d.carrier}): {!d.tracking_number ? "no tracking number" : d.tracking_url ? <a href={d.tracking_url} rel="noopener noreferrer" target="_blank">{d.tracking_number}</a> : d.tracking_number}</p>
        </div>
      )}
      {error && <p className="error-text" role="alert" style={{ marginTop: 12 }}>{error}</p>}
    </div>
  );
}
