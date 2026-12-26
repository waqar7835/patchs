import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { API_URL, SHOP_TAG } from "@/lib/server";

/** Called by the back office after a change, so the shop shows it at once instead of from cache. */
export async function POST(req: NextRequest) {
  const me = await fetch(`${API_URL}/api/v1/auth/me`, {
    headers: { cookie: req.headers.get("cookie") ?? "" }, cache: "no-store", signal: AbortSignal.timeout(8000),
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!me?.is_admin) return NextResponse.json({ detail: "Admins only." }, { status: 403 });
  revalidateTag(SHOP_TAG);
  return NextResponse.json({ status: "ok" });
}
