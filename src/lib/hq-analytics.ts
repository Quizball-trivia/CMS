// How HQ pages show a country.

/** ISO-2 code → flag emoji; anything else → a globe. */
export function countryFlag(code: string | null | undefined): string {
  const c = (code ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '🌐';
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

let regionNames: Intl.DisplayNames | null | undefined;
/** ISO-2 → "Georgia"; non-codes are shown as stored; empty → "Unknown". */
export function countryName(code: string | null | undefined): string {
  const raw = (code ?? '').trim();
  if (!raw) return 'Unknown';
  if (!/^[A-Za-z]{2}$/.test(raw)) return raw;
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
    } catch {
      regionNames = null;
    }
  }
  return regionNames?.of(raw.toUpperCase()) ?? raw.toUpperCase();
}
