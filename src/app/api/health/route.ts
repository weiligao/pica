import { NextResponse } from "next/server";
import { version } from "../../../../package.json";

/**
 * GET /api/health: whether the app answers, and its version. Polled daily by .github/workflows/health.yml. Public, so
 * it must never say anything about the data.
 *
 * @success 200 - { ok: true, version }
 */
export function GET() {
  return NextResponse.json({ ok: true, version }, { headers: { "Cache-Control": "no-store" } });
}
