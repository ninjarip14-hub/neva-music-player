const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export const fa = (value: string | number) =>
  String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

export const faCount = (n: number) =>
  fa(Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, "٬"));

export const songCount = (n: number) => (n === 1 ? "یک آهنگ" : `${faCount(n)} آهنگ`);

export function faTime(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return fa(h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`);
}

/** Combining marks, Arabic diacritics, tatweel and direction marks. */
const MARKS = /[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200e\u200f]/g;

/**
 * Folds the spelling differences that show up in Persian music tags
 * (Arabic ي/ك, hamza, diacritics, presentation forms) so search finds them all.
 */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(MARKS, "")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ةە]/g, "ه")
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .toLowerCase();
}

const GAPS = /[\s\u200c]+/g;

/** «میخوام» also finds «می‌خوام» and «می خوام»: spaces are ignored inside each field. */
export const buildHaystack = (...parts: string[]) =>
  parts.map((part) => normalize(part).replace(GAPS, "")).join("|");

export const searchTerms = (query: string) => normalize(query).split(GAPS).filter(Boolean);

export const collator = new Intl.Collator("fa", { numeric: true, sensitivity: "base" });

export const artistName = (artist: string) => artist || "خوانندهٔ ناشناس";
