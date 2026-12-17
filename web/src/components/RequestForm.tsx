"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api, readCountry } from "@/lib/client";
import { SITE } from "@/lib/site";

const DRAFT = "pn_request_draft";
const TEXT_FIELDS = ["type", "width", "height", "colors", "quantity", "needed_by", "notes"] as const;

const MAX_FILE_MB = 25;
const ACCEPT = ".png,.jpg,.jpeg,.svg,.ai,.pdf";

type Errors = Partial<Record<"quantity" | "artwork" | "width" | "height", string>>;

export function RequestForm() {
  const [fileName, setFileName] = useState<string>("");
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);

  // After signing in, put back what the customer had typed (a file cannot be restored).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT);
      if (!raw || !form.current) return;
      const draft = JSON.parse(raw) as Record<string, string>;
      for (const name of TEXT_FIELDS) {
        const el = form.current.elements.namedItem(name);
        if (name === "type" && el instanceof RadioNodeList) el.value = draft[name] ?? "embroidered";
        else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.value = draft[name] ?? "";
      }
      sessionStorage.removeItem(DRAFT);
      setStatus("Welcome back. Please attach your artwork again, then send.");
    } catch {
      /* ignore */
    }
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next: Errors = {};

    const qty = Number(data.get("quantity"));
    if (!Number.isInteger(qty) || qty < SITE.customMinQty) {
      next.quantity = `Minimum is ${SITE.customMinQty} pieces.`;
    }
    for (const key of ["width", "height"] as const) {
      const v = String(data.get(key) ?? "").trim();
      if (v && !(Number(v) > 0)) next[key] = "Enter a number in mm.";
    }
    const file = data.get("artwork");
    if (file instanceof File && file.size > 0 && file.size > MAX_FILE_MB * 1024 * 1024) {
      next.artwork = `File is larger than ${MAX_FILE_MB} MB.`;
    }

    setErrors(next);
    if (Object.keys(next).length > 0) {
      setStatus("");
      return;
    }

    const body = new FormData();
    body.set("type", String(data.get("type")));
    body.set("quantity", String(qty));
    body.set("country", readCountry() ?? "UK");
    for (const [field, name] of [["width", "width_mm"], ["height", "height_mm"], ["colors", "colors"], ["needed_by", "needed_by"], ["notes", "notes"]] as const) {
      const v = String(data.get(field) ?? "").trim();
      if (v) body.set(name, v);
    }
    if (file instanceof File && file.size > 0) body.set("artwork", file);

    setBusy(true);
    setStatus("");
    try {
      const created = await api<{ number: string }>("/api/v1/requests", { method: "POST", body });
      router.push(`/account/requests/${created.number}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        const draft: Record<string, string> = {};
        for (const name of TEXT_FIELDS) draft[name] = String(data.get(name) ?? "");
        try { sessionStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* ignore */ }
        window.location.href = "/sign-in?next=/custom-request";
        return;
      }
      setStatus((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form ref={form} className="form-card" onSubmit={onSubmit} noValidate aria-labelledby="form-title">
      <h2 id="form-title" className="form-card__title">CUSTOM PATCH REQUEST</h2>

      <fieldset className="type-grid">
        <legend className="field-label">Patch type</legend>
        <label className="type-card">
          <input type="radio" name="type" value="embroidered" defaultChecked />
          <span className="type-card__check" aria-hidden="true">✓</span>
          <span className="type-card__letter" aria-hidden="true">A</span>
          <div className="type-card__name">Embroidered Patch</div>
          <div className="type-card__sub">Classic stitched thread</div>
        </label>
        <label className="type-card">
          <input type="radio" name="type" value="dtf" />
          <span className="type-card__check" aria-hidden="true">✓</span>
          <span className="type-card__letter" aria-hidden="true">B</span>
          <div className="type-card__name">DTF Patch</div>
          <div className="type-card__sub">High-definition print transfer</div>
        </label>
      </fieldset>

      <span className="field-label">Artwork upload</span>
      <label className="dropzone">
        <input
          type="file"
          name="artwork"
          accept={ACCEPT}
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
        />
        <svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="#6B5D44" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M17 23V7M11 12l6-6 6 6M5 21v6h24v-6" />
        </svg>
        <div className="dropzone__title">{fileName || "Drop your artwork here or browse"}</div>
        <div className="dropzone__sub">Accepts PNG, JPG, SVG, AI, or PDF (up to {MAX_FILE_MB} MB)</div>
      </label>
      {errors.artwork && <p className="error-text" role="alert" style={{ marginTop: -18, marginBottom: 18 }}>{errors.artwork}</p>}

      <span className="field-label">Dimensions and colors</span>
      <div className="grid-3">
        <label className="field">Width (mm)
          <input className={`input${errors.width ? " input--error" : ""}`} name="width" inputMode="decimal" placeholder="e.g., 75" />
          {errors.width && <span className="error-text">{errors.width}</span>}
        </label>
        <label className="field">Height (mm)
          <input className={`input${errors.height ? " input--error" : ""}`} name="height" inputMode="decimal" placeholder="e.g., 75" />
          {errors.height && <span className="error-text">{errors.height}</span>}
        </label>
        <label className="field">Number of colors
          <input className="input" name="colors" inputMode="numeric" placeholder="e.g., 4" />
        </label>
      </div>

      <div className="grid-2">
        <label className="field">Quantity (min. {SITE.customMinQty})
          <input
            className={`input${errors.quantity ? " input--error" : ""}`}
            name="quantity"
            inputMode="numeric"
            defaultValue={SITE.customMinQty}
            aria-invalid={Boolean(errors.quantity)}
          />
          {errors.quantity && <span className="error-text" role="alert">{errors.quantity}</span>}
        </label>
        <label className="field">Needed by date
          <input className="input" type="date" name="needed_by" />
        </label>
      </div>

      <label className="field-label">
        Anything else we should know? <small>(backing, edge type, comments)</small>
        <textarea className="textarea" name="notes" placeholder="Describe your custom patch details..." />
      </label>

      {status && <p className="form-status" role="status">{status}</p>}
      <button type="submit" className="btn btn--primary submit" disabled={busy}>{busy ? "Sending..." : "Send my request"}</button>
      <p className="form-note">Sign in with an emailed code or Google to send.</p>
    </form>
  );
}
