import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { storeUpload } from "@/lib/uploads";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  }
  try {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "فایلی نرسید." }, { status: 400 });
    const result = await storeUpload("covers", file);
    return NextResponse.json(result, { status: "error" in result ? 400 : 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "فایل ذخیره نشد. دوباره امتحان کن." }, { status: 500 });
  }
}
