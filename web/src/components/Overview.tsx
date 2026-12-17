"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, STATUS_LABEL, api, post } from "@/lib/client";
import { formatPrice } from "@/lib/site";

type Order = { number: string; status: string; currency: string; total: number; quantity: number; created_at: string; tracking_url: string | null; tracking_number: string | null };
type Req = { number: string; status: string; currency: string; type: string; quantity: number; quote_total: number | null; created_at: string; tracking_url: string | null; tracking_number: string | null };

const date = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Signed-in view of all orders and custom requests, used by /account and /track-order. */
export function Overview({ showSignOut = false }: { showSignOut?: boolean }) {
  const [state, setState] = useState<"loading" | "out" | "in" | "error">("loading");
  const [email, setEmail] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reqs, setReqs] = useState<Req[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const me = await api<{ email: string; is_admin: boolean }>("/api/v1/auth/me");
        setEmail(me.email);
        setIsAdmin(me.is_admin);
        const [o, r] = await Promise.all([api<Order[]>("/api/v1/orders"), api<Req[]>("/api/v1/requests")]);
        setOrders(o);
        setReqs(r);
        setState("in");
      } catch (e) {
        setState(e instanceof ApiError && e.status === 401 ? "out" : "error");
      }
    })();
  }, []);

  if (state === "loading") return <p className="empty">Loading...</p>;
  if (state === "error") return <p className="empty" role="alert">We could not load your orders. Please try again.</p>;
  if (state === "out") {
    return (
      <div className="card">
        <p style={{ marginBottom: 16 }}>Sign in to see your orders, quotes and tracking numbers.</p>
        <Link href="/sign-in?next=/track-order" className="btn btn--primary">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="overview">
      <p className="overview__who">
        Signed in as <strong>{email}</strong>
        {isAdmin && <> · <Link href="/admin">Admin</Link></>}
        {showSignOut && (
          <button
            className="linkbtn"
            onClick={async () => {
              await post("/api/v1/auth/logout");
              window.location.href = "/";
            }}
          >
            Sign out
          </button>
        )}
      </p>

      <h2 className="h3">Custom requests</h2>
      {reqs.length === 0 ? (
        <p className="empty">No custom requests yet. <Link href="/custom-request">Start one</Link>.</p>
      ) : (
        <ul className="rows">
          {reqs.map((r) => (
            <li key={r.number}>
              <Link href={`/account/requests/${r.number}`} className="row">
                <span><strong>{r.number}</strong> · {r.quantity} {r.type === "dtf" ? "DTF" : "embroidered"} patches</span>
                <span className="row__status">{STATUS_LABEL[r.status] ?? r.status}</span>
                <span>{r.quote_total ? formatPrice(r.quote_total, r.currency) : "Awaiting quote"}</span>
                <span className="row__date">{date(r.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="h3">Ready-made orders</h2>
      {orders.length === 0 ? (
        <p className="empty">No orders yet. <Link href="/ready-made">Browse ready-made patches</Link>.</p>
      ) : (
        <ul className="rows">
          {orders.map((o) => (
            <li key={o.number}>
              <Link href={`/account/orders/${o.number}`} className="row">
                <span><strong>{o.number}</strong> · {o.quantity} patches</span>
                <span className="row__status">{STATUS_LABEL[o.status] ?? o.status}</span>
                <span>{formatPrice(o.total, o.currency)}</span>
                <span className="row__date">{date(o.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
