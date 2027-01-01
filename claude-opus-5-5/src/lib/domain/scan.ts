/** Stickers carry the bare order code; a URL ending in one is accepted too. */
export function codeFromScan(text: string): string | null {
  const m = text.trim().toUpperCase().match(/(?:^|[^0-9A-Z])([2-9A-HJKMNP-Z]{8})\/?$/);
  return m ? m[1] : null;
}
