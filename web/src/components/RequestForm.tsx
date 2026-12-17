"use client";

import { useState } from "react";
import { SITE } from "@/lib/site";

const MAX_FILE_MB = 25;
const ACCEPT = ".png,.jpg,.jpeg,.svg,.ai,.pdf";

type Errors = Partial<Record<"quantity" | "artwork" | "width" | "height", string>>;

export function RequestForm() {
  const [fileName, setFileName] = useState<string>("");
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<string>("");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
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
    // Sending requests arrives with accounts and the API (next build step).
    setStatus("Looks good. Sign-in and sending are added in the next build step, so nothing is sent yet.");
  }

  return (
    <form className="form-card" onSubmit={onSubmit} noValidate aria-labelledby="form-title">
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
      <button type="submit" className="btn btn--primary submit">Send my request</button>
      <p className="form-note">Sign in with an emailed code or Google to send.</p>
    </form>
  );
}
