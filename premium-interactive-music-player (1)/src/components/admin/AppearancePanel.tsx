"use client";
import { useEffect, useRef, useState } from "react";
import { call, messageOf } from "@/lib/admin-api";
import type { SiteSettings } from "@/lib/settings";
import { fa } from "@/lib/text";
import { THEMES } from "@/lib/theme/palette";
import { useSettings } from "@/stores/settings";
import { toast } from "@/stores/toast";
import { Slider, Switch } from "./parts";

/** Changes show on the page straight away; visitors get them after saving. */
export default function AppearancePanel() {
  const settings = useSettings();
  const saved = useRef(settings);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const last = saved;
    return () => useSettings.setState(last.current);
  }, []);

  const change = (patch: Partial<SiteSettings>) => {
    useSettings.setState(patch);
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      const { settings: stored } = await call<{ settings: SiteSettings }>("/api/settings", { method: "PUT", body: settings });
      saved.current = stored;
      useSettings.setState(stored);
      setDirty(false);
      toast("ظاهر سایت ذخیره شد.");
    } catch (error) {
      toast(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="panel">
        <h2>رنگ</h2>
        <Switch
          label="رنگ از روی کاور آهنگ"
          hint="خاموش که باشد، همیشه رنگ‌های همین پایین استفاده می‌شوند."
          checked={settings.autoTheme}
          onChange={(autoTheme) => change({ autoTheme })}
        />
        <p className="label mt-4">تم پیش‌فرض</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="تم پیش‌فرض">
          {Object.entries(THEMES).map(([id, { name, colors }]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={settings.defaultTheme === id}
              className="rounded-2xl bg-white/[.08] p-3 text-start text-[15px] font-medium aria-checked:outline-2 aria-checked:outline-accent"
              onClick={() => change({ defaultTheme: id, primaryColor: colors[0], accentColor: colors[1] })}
            >
              <span className="mb-2 block h-9 rounded-[10px]" style={{ background: `linear-gradient(100deg, ${colors.join(", ")})` }} />
              {name}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {(
            [
              ["primaryColor", "رنگ اصلی"],
              ["accentColor", "رنگ دوم"],
            ] as const
          ).map(([name, label]) => (
            <label key={name} className="flex cursor-pointer items-center justify-between rounded-2xl bg-white/[.08] px-4 py-3">
              {label}
              <input
                type="color"
                className="h-8 w-11 cursor-pointer rounded-lg bg-transparent"
                value={settings[name]}
                onChange={(event) => change({ [name]: event.target.value })}
              />
            </label>
          ))}
        </div>
      </section>
      <section className="panel flex flex-col">
        <h2>نور، شیشه و حرکت</h2>
        <Slider
          label="شدت نور"
          max={100}
          value={settings.glowIntensity}
          unit={`${fa(settings.glowIntensity)}٪`}
          onChange={(glowIntensity) => change({ glowIntensity })}
        />
        <Slider
          label="ماتی شیشه‌ها"
          max={60}
          value={settings.blurIntensity}
          unit={`${fa(settings.blurIntensity)} پیکسل`}
          onChange={(blurIntensity) => change({ blurIntensity })}
        />
        <Switch
          label="انیمیشن‌ها"
          hint="لرزش سیم، چرخش کاور و حرکت نور."
          checked={settings.animations}
          onChange={(animations) => change({ animations })}
        />
        <button type="button" className="btn btn-accent mt-auto" disabled={!dirty || busy} onClick={() => void save()}>
          {busy ? "در حال ذخیره…" : dirty ? "ذخیره برای همه" : "ذخیره شده"}
        </button>
      </section>
    </div>
  );
}
