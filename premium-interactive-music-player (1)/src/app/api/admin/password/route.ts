import { NextRequest, NextResponse } from "next/server";
import { endOtherSessions, getPasswordHash, isAdminAuthenticated, setPasswordHash, verifyPassword } from "@/lib/auth";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  }
  try {
    const { current, next } = await req.json();
    if (!next || String(next).length < 6) {
      return NextResponse.json({ error: "رمز جدید باید حداقل ۶ کاراکتر باشد" }, { status: 400 });
    }
    const hash = await getPasswordHash();
    const ok = await verifyPassword(String(current ?? ""), hash);
    if (!ok) return NextResponse.json({ error: "رمز فعلی اشتباه است" }, { status: 401 });
    await setPasswordHash(String(next));
    await endOtherSessions();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
