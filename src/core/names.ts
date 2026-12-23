const LEGAL = /\b(PRIVATE|PVT|LIMITED|LTD|INC|INCORPORATED|CORPORATION|CORP|COMPANY|CO|LLP|LLC|PLC|OPC|SDN|BHD|JSC|PT|CV|TBK|GMBH|INTL|INTERNATIONAL)\b/g;
const TITLE = /^(M\/?S|MESSRS|MR|MRS|MD|SMT|SRI|SHRI|SHREE|KUMARI|DR|ER)\b\.? */;

/** A spelling-proof key, so "M/S. Sunrise Const. Pvt Ltd" and "SUNRISE CONST" meet on one page. */
export function nameKey(name: string): string {
  let s = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  s = s.replace(/\((FORMERLY|FOR|PREVIOUSLY|FORMELY)[^)]*\)?/g, " ").replace(/&AMP;|&/g, " AND ").replace(/^\s+/, "");
  s = s.replace(/^M ?[/\\.] ?S\.? */, "").replace(TITLE, "").replace(TITLE, "");
  const plain = s.replace(/[^A-Z0-9]+/g, " ").trim();
  const short = plain.replace(LEGAL, " ").replace(/\bCONST\b/g, "CONSTRUCTION").replace(/\bENT\b/g, "ENTERPRISES").replace(/ +/g, " ").trim();
  return (short.length > 2 ? short : plain).replace(/ /g, "-").toLowerCase().slice(0, 80);
}

/** SHOUTED NAMES set down. Leaves names that already use lower case alone, and keeps initials. */
export function calmName(name: string): string {
  const s = name.replace(/\s+/g, " ").trim();
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) return s;
  return s.toLowerCase().replace(/(^|[\s(/&.,\-'"])([a-zà-ÿ])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Llc|Llp|Jv|Dpwh|Nh|Rcc|Cc|Usa|Uk|Pwd|Phc|Gp|Lp)\b/g, (w) => w.toUpperCase())
    .replace(/(?<=\S )(Of|And|The|For|In|On|At|To|From|By|With|Along|Under|Near)\b(?= )/g, (w) => w.toLowerCase())
    // Initials: a short word with no vowel is not a word.
    .replace(/\b(?!(?:St|Jr|Sr|Ltd|Pvt|Dr|Mr|Mrs|Ms|Rd|Rds|Nr|Brgy|Bldg|Blvd|Hwy|Pwy|Mt|Pls|Sy|Ng|Ty|Ly|By|My|Fly|Dry|Km|Ch|Sq|Mtr|Mtrs|Br|Brdg|Prk|Ft|Cr|Blk|Dpt|Nth|Th|Rd|Nd|Nh|Jct|Crk|Pkg|Vill|Dst|Dist|Const|Mts|Lgth|Cmpd|Bdry|Cntr)\b)[B-DF-HJ-NP-TV-XZ][b-df-hj-np-tv-xz]{1,3}\b/g, (w) => w.toUpperCase())
    .replace(/'S\b/g, "'s").replace(/\/S\b/g, "/s").replace(/\bAnd\/Or\b/g, "and/or").replace(/\(([a-z]{2,5})\)/gi, (m, w: string) => (/^(phase|part|new|old|lot|km|left|right|side|both)$/i.test(w) ? m : m.toUpperCase()));
}
