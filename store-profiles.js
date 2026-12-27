// Only the opaque profile reference and market travel with a catalog entry.
const key = "riwaq.storeProfiles";
function state() {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}
const valid = (v) => /^[A-Z]{2}$/.test(v || "");
export function market(code) {
  if (valid(code)) return code;
  return "";
}
export function selectedProfile(k) {
  const p = state()[k];
  return {
    ...p?.entries?.find((e) => e.id === p.selected),
    market: market(p?.market),
  };
}
export function accountCaption(d) {
  const name = state()[d.platform]?.entries?.find(
    (e) => e.id === d.profile,
  )?.name;
  return [name || d.profile?.slice(0, 6), d.market].filter(Boolean).join(" · ");
}
export function storeControls(box, k, t, onChange, existing) {
  const root = state(),
    p = (root[k] ??= { entries: [] });
  for (const { digital: d } of existing) {
    if (
      d?.profile &&
      d.platform === k &&
      !p.entries.some((e) => e.id === d.profile)
    ) {
      p.entries.push({
        id: d.profile,
        name: d.profile.slice(0, 6),
        market: d.market,
      });
    }
  }
  box.innerHTML = `<label>${t("ملف الحساب|Account profile")}<select id="storeAccount"></select></label>
 <div class="digitalActions"><button type="button" id="newAccount">${t("إضافة حساب|Add profile")}</button><button type="button" id="renameProfile">${t("تسمية|Rename")}</button><button type="button" id="forgetAccount">${t("إزالة الاسم المحلي|Remove local alias")}</button></div>
 <label>${t("بلد المتجر|Store country")}<select id="storeMarket"></select></label>
 <small>${t("اختر بلد حسابك يدويًا. الاسم المستعار محلي. ينتقل رمز الملف والبلد مع البطاقة. إضافة الاسم لا تسجّل دخولك.|Choose the account region manually. Alias stays here. Profile ID and country follow the card. Naming a profile does not sign you in.")}</small>`;
  const pick = box.querySelector("select"),
    country = box.querySelector("#storeMarket"),
    remove = box.querySelector("#forgetAccount");
  const names = new Intl.DisplayNames([document.documentElement.lang], {
    type: "region",
    fallback: "none",
  });
  country.add(new Option(t("دون تفضيل|No preference"), ""));
  const regions = [];
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b),
        name = names.of(code);
      if (name && !["ZZ", "XA", "XB"].includes(code))
        regions.push([code, name]);
    }
  for (const [code, name] of regions.sort((a, b) =>
    a[1].localeCompare(b[1], document.documentElement.lang),
  ))
    country.add(new Option(name + " · " + code, code));
  function draw() {
    pick.replaceChildren(new Option(t("دون حساب|No profile"), ""));
    for (const e of p.entries)
      pick.add(
        new Option([e.name, e.market].filter(Boolean).join(" · "), e.id),
      );
    pick.value = p.selected || "";
    country.value = market(p.market);
    box.querySelector("#renameProfile").hidden = remove.hidden = !pick.value;
  }
  function save() {
    const entry = p.entries.find((e) => e.id === p.selected);
    p.market = entry?.market ?? market(p.market);
    localStorage[key] = JSON.stringify(root);
    draw();
    onChange();
  }
  pick.onchange = () => {
    p.selected = pick.value;
    save();
  };
  country.onchange = () => {
    p.market = country.value;
    const entry = p.entries.find((e) => e.id === p.selected);
    if (entry) entry.market = p.market;
    save();
  };
  box.querySelector("#newAccount").onclick = () => {
    const name = prompt(
      t(
        "اسم مستعار للحساب فقط، دون كلمة مرور|Account nickname only, no password",
      ),
    )
      ?.trim()
      .slice(0, 60);
    if (!name) return;
    const id = crypto.randomUUID();
    p.entries.push({ id, name, market: country.value });
    p.selected = id;
    save();
  };
  box.querySelector("#renameProfile").onclick = () => {
    const entry = p.entries.find((e) => e.id === p.selected);
    const name = prompt(t("اسم مستعار|Nickname"), entry.name)
      ?.trim()
      .slice(0, 60);
    if (name) {
      entry.name = name;
      save();
    }
  };
  remove.onclick = () => {
    if (
      !confirm(
        t(
          "إزالة الاسم المحلي؟ تبقى الكتب ورمز الملف على بطاقاتها.|Remove local alias? Books and profile references remain.",
        ),
      )
    )
      return;
    p.entries = p.entries.filter((e) => e.id !== p.selected);
    p.selected = "";
    save();
  };
  draw();
}
