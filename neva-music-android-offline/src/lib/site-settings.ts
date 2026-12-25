import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { cleanSettings, DEFAULT_SETTINGS, type SiteSettings } from "@/lib/settings";

const KEY = "site_settings";

export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    const [row] = await db.select().from(appSettings).where(eq(appSettings.key, KEY));
    return row?.value ? cleanSettings(JSON.parse(row.value)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSiteSettings(patch: unknown): Promise<SiteSettings> {
  const next = cleanSettings(patch, await getSiteSettings());
  const value = JSON.stringify(next);
  await db
    .insert(appSettings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value } });
  return next;
}
