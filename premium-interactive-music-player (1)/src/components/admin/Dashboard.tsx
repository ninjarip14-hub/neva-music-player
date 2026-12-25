"use client";
import { useCallback, useEffect, useState } from "react";
import { call, messageOf } from "@/lib/admin-api";
import { loadSite } from "@/lib/library/actions";
import type { ServerPlaylist, ServerTrack } from "@/lib/types";
import { toast } from "@/stores/toast";
import AppearancePanel from "./AppearancePanel";
import OverviewPanel from "./OverviewPanel";
import PlaylistsPanel from "./PlaylistsPanel";
import SecurityPanel from "./SecurityPanel";
import TracksPanel from "./TracksPanel";

export interface AdminData {
  tracks: ServerTrack[];
  playlists: ServerPlaylist[];
  reload: () => Promise<void>;
}

const TABS = {
  tracks: "آهنگ‌ها",
  playlists: "پلی‌لیست‌ها",
  appearance: "ظاهر",
  overview: "آمار",
  security: "امنیت",
};
type Tab = keyof typeof TABS;

export default function Dashboard({ onSignedOut, onLeave }: { onSignedOut: () => void; onLeave: () => void }) {
  const [tab, setTab] = useState<Tab>("tracks");
  const [data, setData] = useState<Omit<AdminData, "reload"> | null>(null);

  const reload = useCallback(async () => {
    try {
      const [songs, lists] = await Promise.all([
        call<{ tracks: ServerTrack[] }>("/api/tracks"),
        call<{ playlists: ServerPlaylist[] }>("/api/playlists"),
      ]);
      setData({ tracks: songs.tracks, playlists: lists.playlists });
      await loadSite();
    } catch (error) {
      toast(messageOf(error));
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the request, not during the effect
    void reload();
  }, [reload]);

  const signOut = async () => {
    await call("/api/admin/logout", { method: "POST", body: {} }).catch(() => {});
    onSignedOut();
  };

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">مدیریت نِوا</h1>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={onLeave}>
            برگشت به پلیر
          </button>
          <button type="button" className="btn" onClick={() => void signOut()}>
            خروج
          </button>
        </div>
      </header>
      <div role="tablist" aria-label="بخش‌های مدیریت" className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {(Object.keys(TABS) as Tab[]).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            className="btn !bg-transparent text-ink-2 aria-selected:!bg-white/15 aria-selected:text-ink"
            onClick={() => setTab(name)}
          >
            {TABS[name]}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={TABS[tab]}>
        {tab === "appearance" ? (
          <AppearancePanel />
        ) : tab === "security" ? (
          <SecurityPanel onSignedOut={onSignedOut} />
        ) : !data ? (
          <p className="panel text-ink-2">در حال خواندن…</p>
        ) : tab === "tracks" ? (
          <TracksPanel {...data} reload={reload} />
        ) : tab === "playlists" ? (
          <PlaylistsPanel {...data} reload={reload} />
        ) : (
          <OverviewPanel {...data} reload={reload} />
        )}
      </div>
    </>
  );
}
