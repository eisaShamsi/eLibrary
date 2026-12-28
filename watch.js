import { brand, brandName } from "./brand.js";
import "./style.css";
import "./prefs.css";
import { monitor } from "./monitor.js";
import {
  prepareLanguage,
  translator,
  language as currentLanguage,
  packs,
} from "./locale.js";
const requested = new URLSearchParams(location.search).get("lang");
const chosen = Object.hasOwn(packs, requested) ? requested : currentLanguage();
const tag = (await prepareLanguage(chosen)) ? chosen : "en";
const en = tag !== "ar";
const t = translator(tag);
document.documentElement.dir = packs[tag].direction;
document.documentElement.lang = tag;
document.title = brandName + " · " + t("متابعة الصيانة|Maintenance monitor");
document.querySelector(".watchHead").insertAdjacentHTML("afterbegin", brand);
const language = document.querySelector("#language");
language.textContent = t("English|العربية");
language.onclick = () => (location.search = en ? "?lang=ar" : "?lang=en");
const params = location.hash
  .slice(1)
  .match(
    /^([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/,
  );
window.addEventListener("hashchange", () => location.reload());
monitor(document.querySelector("#dashboard"), t, async () => {
  if (!params) return null;
  const [, host, id, viewer] = params;
  const r = await fetch("https://" + host + "/watch/" + id, {
    headers: { Authorization: "Bearer " + viewer },
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw Error();
  return r.json();
});
