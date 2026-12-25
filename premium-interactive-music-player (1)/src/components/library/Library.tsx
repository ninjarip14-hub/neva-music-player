"use client";
import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import Icon from "@/components/ui/Icon";
import { findMusic } from "@/lib/library/actions";
import { faCount, songCount } from "@/lib/text";
import { isPlaylist, useLibrary, useVisibleKeys } from "@/stores/library";
import { CollectionMenu, FIXED_COLLECTIONS, SortMenu, SourceMenu } from "./menus";
import SongList from "./SongList";

type MenuName = "collection" | "sort" | "source";

function useCollectionTitle() {
  return useLibrary(({ collection, sitePlaylists, myPlaylists }) => {
    const id = collection.slice(collection.indexOf(":") + 1);
    return (
      FIXED_COLLECTIONS[collection] ??
      (collection.startsWith("site:")
        ? sitePlaylists.find((p) => String(p.id) === id)?.title
        : myPlaylists.find((p) => p.id === id)?.title) ??
      FIXED_COLLECTIONS.device
    );
  });
}

function EmptyList() {
  const query = useLibrary((s) => s.query);
  const collection = useLibrary((s) => s.collection);
  if (query) {
    return (
      <div className="empty">
        <p>چیزی با «{query}» پیدا نشد.</p>
        <button type="button" className="link" onClick={() => useLibrary.setState({ query: "" })}>
          پاک کردن جستجو
        </button>
      </div>
    );
  }
  if (collection === "device") {
    return (
      <div className="empty">
        <p>هنوز آهنگی از این دستگاه اینجا نیست.</p>
        <button type="button" className="link" onClick={() => void findMusic()}>
          پیدا کردن آهنگ‌ها
        </button>
      </div>
    );
  }
  return (
    <div className="empty">
      <p>
        {collection === "liked"
          ? "هنوز آهنگی را نپسندیده‌ای. قلبِ کنار نام آهنگ را بزن."
          : "این فهرست خالی است. از گزینه‌های هر آهنگ، «افزودن به پلی‌لیست» را بزن."}
      </p>
    </div>
  );
}

const Skeleton = () => (
  <div className="songs" aria-hidden>
    {Array.from({ length: 7 }, (_, i) => (
      <div key={i} className="skeleton" style={{ animationDelay: `${i * 90}ms` }}>
        <span />
        <span />
      </div>
    ))}
  </div>
);

export default function Library() {
  const keys = useVisibleKeys();
  const title = useCollectionTitle();
  const collection = useLibrary((s) => s.collection);
  const query = useLibrary((s) => s.query);
  const scan = useLibrary((s) => s.scan);
  const [menu, setMenu] = useState<{ name: MenuName; anchor: HTMLElement } | null>(null);

  const trigger = (name: MenuName) => ({
    type: "button" as const,
    "aria-haspopup": "menu" as const,
    "aria-expanded": menu?.name === name,
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      const anchor = event.currentTarget;
      setMenu((open) => (open?.name === name ? null : { name, anchor }));
    },
  });
  const close = () => setMenu(null);

  const status = scan
    ? scan.total
      ? `${faCount(scan.done)} از ${faCount(scan.total)} آهنگ خوانده شد`
      : `در حال گشتن، ${faCount(scan.found)} آهنگ تا اینجا`
    : songCount(keys.length);

  return (
    <section className="library" aria-label={title}>
      <header className="library-head">
        <div className="min-w-0">
          <button {...trigger("collection")} className="collection">
            <h2>{title}</h2>
            <Icon name="chevron" size={20} />
          </button>
          <p className="library-status" aria-live="polite">
            {status}
          </p>
        </div>
        <div className="flex">
          {!isPlaylist(collection) && (
            <button {...trigger("sort")} className="icon-btn" aria-label="مرتب‌سازی" title="مرتب‌سازی">
              <Icon name="sort" />
            </button>
          )}
          <button {...trigger("source")} className="icon-btn" aria-label="افزودن آهنگ" title="افزودن آهنگ">
            <Icon name="plus" />
          </button>
        </div>
      </header>

      <label className="search">
        <Icon name="search" size={19} />
        <input
          id="search"
          type="search"
          value={query}
          placeholder="جستجوی آهنگ یا خواننده"
          autoComplete="off"
          onChange={(event) => useLibrary.setState({ query: event.target.value })}
        />
      </label>

      {keys.length ? <SongList key={collection} keys={keys} /> : scan ? <Skeleton /> : <EmptyList />}

      <AnimatePresence>
        {menu?.name === "collection" && <CollectionMenu key="c" anchor={menu.anchor} onClose={close} />}
        {menu?.name === "sort" && <SortMenu key="o" anchor={menu.anchor} onClose={close} />}
        {menu?.name === "source" && <SourceMenu key="s" anchor={menu.anchor} onClose={close} />}
      </AnimatePresence>
    </section>
  );
}
