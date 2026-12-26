"use client";

import { useState } from "react";
import { uploadPicture } from "@/lib/admin";
import { Pic } from "./Pic";

/** Choose a picture, upload it at once and show it. The form around it saves the address. */
export function PictureField({ label, hint, kind, value, onChange, onClear, clearLabel }: {
  label: string; hint: string; kind: "product" | "logo" | "icon"; value: string;
  onChange: (url: string) => void; onClear?: () => void; clearLabel?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="picture">
      <div className={`picture__box picture__box--${kind}`}>
        {value ? <Pic src={value} alt={`Current ${label.toLowerCase()}`} width={160} height={160} /> : <span>No picture yet</span>}
      </div>
      <div>
        <label className="field-label">{label}
          <input
            type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} style={{ display: "block", marginTop: 8 }}
            onChange={async (e) => {
              const input = e.target;
              const file = input.files?.[0];
              if (!file) return;
              setBusy(true);
              setError("");
              try { onChange(await uploadPicture(file, kind)); } catch (err) { setError((err as Error).message); }
              setBusy(false);
              input.value = "";
            }}
          />
        </label>
        <p className="hint">{busy ? "Uploading..." : hint}</p>
        {onClear && value && <button type="button" className="linkbtn linkbtn--flush" onClick={onClear}>{clearLabel}</button>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </div>
    </div>
  );
}
