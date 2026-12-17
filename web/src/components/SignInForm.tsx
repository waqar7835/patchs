"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, post, safeNext } from "@/lib/client";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (o: { client_id: string; callback: (r: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function SignInForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const googleBtn = useRef<HTMLDivElement>(null);

  const done = () => {
    router.push(next);
    router.refresh();
  };

  useEffect(() => {
    let cancelled = false;
    api<{ google_client_id: string }>("/api/v1/config")
      .then(({ google_client_id }) => {
        if (!google_client_id || cancelled) return;
        const s = document.createElement("script");
        s.src = "https://accounts.google.com/gsi/client";
        s.async = true;
        s.onload = () => {
          if (!window.google || !googleBtn.current) return;
          window.google.accounts.id.initialize({
            client_id: google_client_id,
            callback: ({ credential }) => {
              post("/api/v1/auth/google", { credential }).then(done).catch((e) => setError(e.message));
            },
          });
          window.google.accounts.id.renderButton(googleBtn.current, { theme: "outline", size: "large", width: 300 });
        };
        document.head.appendChild(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/api/v1/auth/request-code", { email });
      setStep("code");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/api/v1/auth/verify-code", { email, code });
      done();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card">
      {step === "email" ? (
        <form onSubmit={sendCode} noValidate>
          <label className="field-label" htmlFor="email">Email address</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <p className="form-note" style={{ textAlign: "left", margin: "10px 0 18px" }}>We email you a 6-digit code. No password needed.</p>
          <button className="btn btn--primary submit" disabled={busy}>{busy ? "Sending..." : "Email me a code"}</button>
        </form>
      ) : (
        <form onSubmit={verify} noValidate>
          <p style={{ marginBottom: 14 }}>We sent a code to <strong>{email}</strong>. It is valid for 10 minutes.</p>
          <label className="field-label" htmlFor="code">6-digit code</label>
          <input id="code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <button className="btn btn--primary submit" style={{ marginTop: 18 }} disabled={busy || code.length !== 6}>{busy ? "Checking..." : "Sign in"}</button>
          <button type="button" className="linkbtn" onClick={() => { setStep("email"); setCode(""); setError(""); }}>Use a different email</button>
        </form>
      )}
      {error && <p className="error-text" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      <div ref={googleBtn} style={{ marginTop: 20, display: "flex", justifyContent: "center" }} />
    </div>
  );
}
