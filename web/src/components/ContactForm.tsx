"use client";

import { useState } from "react";
import { api } from "@/lib/client";

export function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/contact", {
        method: "POST",
        body: JSON.stringify({
          name: f.get("name"),
          email: f.get("email"),
          whatsapp: f.get("whatsapp"),
          message: f.get("message"),
          website: f.get("website"),
        }),
      });
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="form-card" role="status">
        <h2 className="form-card__title">THANK YOU</h2>
        <p>We got your message and will reply by email, or on WhatsApp if you left a number.</p>
      </div>
    );
  }

  return (
    <form className="form-card" onSubmit={onSubmit} aria-labelledby="contact-form-title">
      <h2 id="contact-form-title" className="form-card__title">SEND US A MESSAGE</h2>
      <label className="field" style={{ marginBottom: 16 }}>Name
        <input className="input" name="name" autoComplete="name" required maxLength={120} />
      </label>
      <label className="field" style={{ marginBottom: 16 }}>Email
        <input className="input" type="email" name="email" autoComplete="email" required maxLength={254} />
      </label>
      <label className="field" style={{ marginBottom: 16 }}>WhatsApp number <small>(optional, with country code)</small>
        <input className="input" type="tel" name="whatsapp" autoComplete="tel" placeholder="+44 7700 900123" maxLength={30} />
      </label>
      <label className="field" style={{ marginBottom: 16 }}>Message
        <textarea className="textarea" name="message" required minLength={5} maxLength={4000} placeholder="How can we help?" />
      </label>
      {/* Spam trap: hidden from people, bots tend to fill it in. */}
      <div aria-hidden="true" style={{ position: "absolute", left: -9999 }}>
        <label>Leave this empty <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {error && <p className="error-text" role="alert" style={{ marginBottom: 10 }}>{error}</p>}
      <button type="submit" className="btn btn--primary submit" disabled={busy}>{busy ? "Sending..." : "Send message"}</button>
    </form>
  );
}
