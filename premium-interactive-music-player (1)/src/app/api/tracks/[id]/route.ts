import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { tracks } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { readTrackInput } from "@/lib/track-input";
import { discardUpload } from "@/lib/uploads";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه درست نیست." }, { status: 400 });

  try {
    const body = (await request.json()) as Record<string, unknown>;

    // Open to every listener: counting plays and likes.
    if (body.action === "play") {
      await db.update(tracks).set({ playCount: sql`${tracks.playCount} + 1` }).where(eq(tracks.id, id));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "like") {
      const delta = body.delta === -1 ? -1 : 1;
      await db
        .update(tracks)
        .set({ likeCount: sql`greatest(0, ${tracks.likeCount} + ${delta}::int)` })
        .where(eq(tracks.id, id));
      return NextResponse.json({ ok: true });
    }

    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
    }
    const input = readTrackInput(body);
    if (!Object.keys(input).length || input.title === "" || input.fileUrl === "") {
      return NextResponse.json({ error: "نام آهنگ و فایل صوتی لازم است." }, { status: 400 });
    }
    const [before] = await db.select().from(tracks).where(eq(tracks.id, id));
    if (!before) return NextResponse.json({ error: "این آهنگ دیگر وجود ندارد." }, { status: 404 });
    const [track] = await db.update(tracks).set(input).where(eq(tracks.id, id)).returning();
    if (track.fileUrl !== before.fileUrl) await discardUpload(before.fileUrl);
    if (track.coverUrl !== before.coverUrl) await discardUpload(before.coverUrl);
    return NextResponse.json({ track });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "تغییرات ذخیره نشد. دوباره امتحان کن." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  }
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه درست نیست." }, { status: 400 });
  try {
    const [gone] = await db.delete(tracks).where(eq(tracks.id, id)).returning();
    if (gone) await Promise.all([discardUpload(gone.fileUrl), discardUpload(gone.coverUrl)]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "آهنگ حذف نشد. دوباره امتحان کن." }, { status: 500 });
  }
}
