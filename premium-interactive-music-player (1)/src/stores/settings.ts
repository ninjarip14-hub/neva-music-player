import { create } from "zustand";
import { DEFAULT_SETTINGS, type SiteSettings } from "@/lib/settings";

export const useSettings = create<SiteSettings>()(() => DEFAULT_SETTINGS);
