import { NextRequest, NextResponse } from "next/server";
import { createSession, getPasswordHash, verifyPassword } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    if (!password || typeof password !== "string") {
      return NextResponse.json({ error: "رمز عبور الزامی است" }, { status: 400 });
    }
    const hash = await getPasswordHash();
    const ok = await verifyPassword(password, hash);
    if (!ok) {
      // small delay to slow brute force
      await new Promise((r) => setTimeout(r, 600));
      return NextResponse.json({ error: "رمز عبور اشتباه است" }, { status: 401 });
    }
    await createSession();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
