import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { tracks } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { readTrackInput } from "@/lib/track-input";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(tracks).orderBy(desc(tracks.createdAt)).limit(2000);
    return NextResponse.json({ tracks: rows });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ tracks: [], error: "آهنگ‌ها خوانده نشدند." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  }
  try {
    const { title, fileUrl, ...rest } = readTrackInput(await request.json());
    if (!title || !fileUrl) {
      return NextResponse.json({ error: "نام آهنگ و فایل صوتی لازم است." }, { status: 400 });
    }
    const [track] = await db.insert(tracks).values({ artist: "", genre: "", ...rest, title, fileUrl }).returning();
    return NextResponse.json({ track });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "آهنگ ثبت نشد. دوباره امتحان کن." }, { status: 500 });
  }
}
