import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { playlists, playlistTracks } from "@/db/schema";
import { eq } from "drizzle-orm";
import { isAdminAuthenticated } from "@/lib/auth";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  const { id } = await params;
  const pid = parseInt(id);
  if (isNaN(pid)) return NextResponse.json({ error: "شناسه نامعتبر" }, { status: 400 });
  try {
    const body = await req.json();
    const patch: Record<string, unknown> = {};
    for (const k of ["title", "description", "coverUrl", "isFeatured"]) {
      if (body[k] !== undefined) patch[k] = body[k];
    }
    if (Object.keys(patch).length) {
      await db.update(playlists).set(patch).where(eq(playlists.id, pid));
    }
    if (Array.isArray(body.trackIds)) {
      await db.delete(playlistTracks).where(eq(playlistTracks.playlistId, pid));
      for (let i = 0; i < body.trackIds.length; i++) {
        const tid = parseInt(String(body.trackIds[i]));
        if (!isNaN(tid)) await db.insert(playlistTracks).values({ playlistId: pid, trackId: tid, position: i });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "خطا در ویرایش" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  const { id } = await params;
  const pid = parseInt(id);
  if (isNaN(pid)) return NextResponse.json({ error: "شناسه نامعتبر" }, { status: 400 });
  await db.delete(playlists).where(eq(playlists.id, pid));
  return NextResponse.json({ ok: true });
}
