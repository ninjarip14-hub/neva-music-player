/**
 * A lot of Persian MP3s carry tags written in Windows-1256 (or raw UTF-8) but
 * labelled as Latin-1, so «محسن» arrives as "ãÍÓä". This puts them back.
 */
const CP1252 = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
const HIGH_BYTES = new Map([...CP1252].map((char, i) => [char, 0x80 + i]));

function toBytes(text: string): Uint8Array | null {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const byte = code <= 0xff ? code : HIGH_BYTES.get(text[i]);
    if (byte === undefined) return null;
    bytes[i] = byte;
  }
  return bytes;
}

const PERSIAN_LETTER = /[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/g;
const PERSIAN_RUN = /[\u0621-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]{2}/;

export function repairText(text: string): string {
  if (/[\u0600-\u06ff]/.test(text) || !/[^\x00-\x7f]/.test(text)) return text;
  const bytes = toBytes(text);
  if (!bytes) return text;

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Not UTF-8 in disguise.
  }

  const decoded = new TextDecoder("windows-1256").decode(bytes);
  const high = bytes.reduce((n, b) => n + (b > 0x7f ? 1 : 0), 0);
  const letters = decoded.match(PERSIAN_LETTER)?.length ?? 0;
  // Names such as "Björk" or "Beyoncé" never form runs of Persian letters.
  if (!PERSIAN_RUN.test(decoded) || letters / high < 0.7) return text;
  return decoded.replace(/[يى]/g, "ی").replace(/ك/g, "ک");
}
