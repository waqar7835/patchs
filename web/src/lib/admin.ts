// Small helpers for the back office screens.
import { useCallback, useEffect, useState } from "react";
import { api } from "./client";

export type Run = (fn: () => Promise<unknown>, ok?: string) => Promise<boolean>;

export function useList<T>(path: string) {
  const [rows, setRows] = useState<T[]>([]);
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    api<T[]>(path).then((r) => { setRows(r); setError(""); }).catch((e: Error) => setError(e.message));
  }, [path]);
  useEffect(reload, [reload]);
  return [rows, reload, error] as const;
}

export const send = <T,>(method: "PATCH" | "PUT" | "POST", path: string, body: unknown) =>
  api<T>(path, { method, body: JSON.stringify(body) });

/** 1234 -> "12.34" */
export const major = (n: number | null) => (n == null ? "" : (n / 100).toFixed(2));

/** "12.34" -> 1234, "" -> null. Anything else (like "4,99") is an error, never a silent change. */
export function minor(text: string, label = "price"): number | null {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error(`"${t}" is not a valid ${label}. Write it like 4.99.`);
  return Math.round(Number(t) * 100);
}

export function whole(text: string, label: string): number {
  if (!/^\d+$/.test(text.trim())) throw new Error(`"${text}" is not a valid ${label}. Use a whole number.`);
  return Number(text);
}

export async function uploadPicture(file: File, kind: "product" | "logo" | "icon"): Promise<string> {
  const body = new FormData();
  body.set("kind", kind);
  body.set("file", file);
  return (await api<{ url: string }>("/api/v1/admin/media", { method: "POST", body })).url;
}

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-$/, "");
