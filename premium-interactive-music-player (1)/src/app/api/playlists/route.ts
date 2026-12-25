import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { playlists, playlistTracks, tracks } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pls = await db.select().from(playlists).orderBy(desc(playlists.createdAt));
    const withTracks = await Promise.all(
      pls.map(async (p) => {
        const pts = await db
          .select({ track: tracks, position: playlistTracks.position })
          .from(playlistTracks)
          .innerJoin(tracks, eq(playlistTracks.trackId, tracks.id))
          .where(eq(playlistTracks.playlistId, p.id));
        pts.sort((a, b) => a.position - b.position);
        return { ...p, tracks: pts.map((x) => x.track) };
      })
    );
    return NextResponse.json({ playlists: withTracks });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ playlists: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "دوباره وارد شو." }, { status: 401 });
  }
  try {
    const body = await req.json();
    const { title, description, coverUrl, isFeatured, trackIds } = body;
    if (!title) return NextResponse.json({ error: "نام پلی‌لیست الزامی است" }, { status: 400 });
    const inserted = await db
      .insert(playlists)
      .values({
        title: String(title).slice(0, 200),
        description: String(description ?? "").slice(0, 500),
        coverUrl: String(coverUrl ?? "").slice(0, 1000),
        isFeatured: Boolean(isFeatured),
      })
      .returning();
    const pl = inserted[0];
    if (Array.isArray(trackIds) && trackIds.length) {
      for (let i = 0; i < trackIds.length; i++) {
        const tid = parseInt(String(trackIds[i]));
        if (!isNaN(tid)) {
          await db.insert(playlistTracks).values({ playlistId: pl.id, trackId: tid, position: i });
        }
      }
    }
    return NextResponse.json({ playlist: pl });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "خطا در ساخت پلی‌لیست" }, { status: 500 });
  }
}
