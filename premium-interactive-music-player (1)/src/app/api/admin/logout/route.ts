import { NextResponse } from "next/server";
import { destroySession, isAdminAuthenticated } from "@/lib/auth";

/** `{ everywhere: true }` signs out every device, not only this one. */
export async function POST(request: Request) {
  const { everywhere } = await request.json().catch(() => ({ everywhere: false }));
  await destroySession(everywhere === true && (await isAdminAuthenticated()));
  return NextResponse.json({ ok: true });
}
