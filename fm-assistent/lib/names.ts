// Namen vergelijken tussen een scoutingscreenshot en de save.

export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Zelfde naam op accenten, afkapping of 1-2 weggevallen tekens na. */
export function namesClose(a: string, b: string): boolean {
  const norm = (s: string) => fold(s).replace(/[.…]+$/, "").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (y.length >= 6 && x.startsWith(y)) return true; // afgekapte naam
  // Weggevallen accenttekens zijn weglatingen, geen andere letters: "chrif" in "cherif" wel,
  // "watson" voor "wilson" niet.
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return long.length - short.length <= 2 && short.length >= 6 && isSubsequence(short, long);
}

function isSubsequence(short: string, long: string): boolean {
  let k = 0;
  for (const ch of long) if (ch === short[k]) k++;
  return k === short.length;
}

/** Het model schrijft een letter soms als code ("Niccol&#242;"). */
export const plainText = (s: string) =>
  s.replace(/&#(x[0-9a-f]{1,5}|\d{1,6});/gi, (_, n: string) => String.fromCodePoint(/^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n))).replace(/&amp;/g, "&");
