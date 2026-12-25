import { audioFormats, textFormats } from "./copy-medium.js";
// Portable catalog data only. Local paths, handles and file contents stay off sync.
export function bookURL(value) {
  try {
    const u = new URL(value);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.href.length <= 2048
    )
      return u.href;
  } catch {}
  return "";
}
export function portableDigital(d) {
  if (!d) return;
  if (d.format === "Web" && bookURL(d.url))
    return {
      format: "Web",
      url: bookURL(d.url),
      ...(/^[a-z]{2,16}$/.test(d.platform || "") &&
      /^[A-Z]{2}$/.test(d.market || "")
        ? { platform: d.platform, market: d.market }
        : {}),
      ...(/^[a-f0-9-]{36}$/.test(d.profile || "")
        ? { profile: d.profile }
        : {}),
      ...(d.search === true ? { search: true } : {}),
    };
  if (
    [...textFormats, ...audioFormats].includes(d.format) &&
    typeof d.hash === "string" &&
    /^[a-f0-9]{64}$/.test(d.hash) &&
    Number.isSafeInteger(d.bytes) &&
    d.bytes >= 0
  )
    return { format: d.format, hash: d.hash, bytes: d.bytes };
}
