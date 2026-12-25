import { NextRequest, NextResponse } from "next/server";
import { getSiteSettings, saveSiteSettings } from "@/lib/site-settings";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await getSiteSettings();
  return NextResponse.json({ settings: s });
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  }
  try {
    const body = await req.json();
    const s = await saveSiteSettings(body);
    return NextResponse.json({ settings: s });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "خطا در ذخیره تنظیمات" }, { status: 500 });
  }
}
