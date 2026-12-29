import { brandName } from "./brand.js";
import Dexie from "dexie";
import "./title.css";

const palettes = [
  ["زمرد|Emerald", "#103f39", "#255e50", "#f7d299"],
  ["ياقوت|Sapphire", "#132743", "#325888", "#bbdcff"],
  ["عقيق|Garnet", "#501932", "#883c50", "#ffcaa5"],
  ["بنفسج|Violet", "#372155", "#694b87", "#e6d1ff"],
  ["قهوة|Coffee", "#39271c", "#795039", "#ffe0aa"],
  ["فحم|Charcoal", "#17222c", "#445461", "#c5edec"],
];
const defaults = {
  id: 1,
  name: "",
  site: "",
  palette: 0,
  theme: "shelf",
  photo: "",
  position: 50,
};
const libraries = new Map([[1, defaults]]);
export const validLibrary = (id) =>
  typeof id === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
export function bookLibrary(book) {
  return validLibrary(book.libraryId) ? book.libraryId : 1;
}
export function rememberLibraries(rows) {
  for (const row of rows) {
    const id = bookLibrary(row);
    if (!libraries.has(id)) libraries.set(id, { ...defaults, id });
    const home = row.transfer?.home;
    if (validLibrary(home) && !libraries.has(home))
      libraries.set(home, { ...defaults, id: home });
  }
}
export const currentLibrary = () => saved.id;
export function selectLibrary(id) {
  saved = libraries.get(id) || libraries.get(1);
  localStorage.activeLibrary = String(saved.id);
}
export function libraryName(card, t) {
  return (
    card.name ||
    t("مكتبتي|My library") + (card.id === 1 ? "" : " · " + card.id.slice(0, 6))
  );
}
let saved = defaults,
  commit;
export function validateCard({
  id = 1,
  site = "",
  name,
  palette,
  theme,
  photo,
  position,
  rev,
}) {
  if (
    (id !== 1 && !validLibrary(id)) ||
    typeof site !== "string" ||
    site.length > 200 ||
    typeof name !== "string" ||
    name.length > 120 ||
    !Number.isInteger(palette) ||
    !palettes[palette] ||
    !["shelf", "plain", "glow", "pattern"].includes(theme) ||
    !Number.isInteger(position) ||
    position < 0 ||
    position > 100 ||
    typeof photo !== "string" ||
    photo.length > 16000000 ||
    (photo !== "" &&
      (!photo.startsWith("data:image/jpeg;base64,/9j/") ||
        !/^[A-Za-z0-9+/]+=*$/.test(photo.slice(23)))) ||
    typeof rev !== "string" ||
    !/^\d{13}-[a-f0-9-]{36}$/.test(rev)
  )
    throw Error("Invalid title card");
  return { id, site, name, palette, theme, photo, position, rev };
}
export async function initTitle(db) {
  let card = await db.cards.get(1);
  if (!card && (await Dexie.exists("eLibraryAppearance"))) {
    const legacy = new Dexie("eLibraryAppearance");
    legacy.version(1).stores({ cards: "id" });
    try {
      const previous = await legacy.cards.get(1);
      // Legacy cards predate every explicitly versioned save.
      if (previous) {
        card = await db.transaction("rw", db.cards, async () => {
          const current = await db.cards.get(1);
          if (current) return current;
          const migrated = validateCard({
            ...previous,
            rev: "0000000000001-" + crypto.randomUUID(),
          });
          await db.cards.put(migrated);
          return migrated;
        });
      }
    } finally {
      legacy.close();
    }
  }
  for (const item of await db.cards.toArray()) libraries.set(item.id, item);
  saved = libraries.get(1);
}
export function setTitleCommit(fn) {
  commit = fn;
}
export function applyCard(card, t) {
  const old = libraries.get(card.id);
  if (old?.rev && old.rev >= card.rev) return;
  libraries.set(card.id, card);
  if (saved.id === card.id) saved = card;
  if (document.querySelector("main .hero")) showTitle(t);
}

function draw(el, card, t) {
  const [, dark, light, accent] = palettes[card.palette];
  el.querySelector(".libraryName").textContent = libraryName(card, t);
  el.dataset.design = card.photo ? "photo" : card.theme;
  el.toggleAttribute("data-original-palette", !!card.palette || !!card.rev);
  el.style.setProperty("--ink", dark);
  el.style.setProperty("--tint", light);
  el.style.setProperty("--highlight", accent);
  el.style.setProperty(
    "--photo",
    card.photo ? 'url("' + card.photo + '")' : "none",
  );
  el.style.setProperty("--focus", card.position + "%");
}
export function showTitle(t) {
  draw(document.querySelector("main .hero"), saved, t);
  const select = document.querySelector("#libraryPicker");
  if (select) {
    select.replaceChildren(
      ...Array.from(
        libraries.values(),
        (card) =>
          new Option(
            libraryName(card, t) + (card.site ? " — " + card.site : ""),
            String(card.id),
          ),
      ),
    );
    select.value = String(saved.id);
  }
  document.title = saved.name ? saved.name + " · " + brandName : brandName;
}
export function editTitle(open, t, back, created) {
  const base = created ? undefined : saved.rev;
  let draft = created ? { ...defaults, id: crypto.randomUUID() } : { ...saved },
    generation = 0;
  open(
    created
      ? t("مكتبة جديدة|New library")
      : t("بطاقة عنوان المكتبة|Library title card"),
    `
 <form id="titleEditor">
 <div class="hero" id="titlePreview"><b class="libraryName"></b></div>
 <label>${t("اسم المكتبة|Library name")}<input id="libraryName" dir="auto" maxlength="120" placeholder="${t("مكتبة بيت الشامسي|The family library")}"></label>
 <label>${t("موقع المكتبة|Library location")}<input id="librarySite" dir="auto" maxlength="200" placeholder="${t("أبوظبي، المنزل|Abu Dhabi, home")}"></label>
 <fieldset><legend>${t("لوحة الألوان|Color palette")}</legend>
 <div class="palette">${palettes.map(([label, dark, light, accent], i) => `<button type="button" data-palette="${i}"><span style="background:linear-gradient(115deg,${dark} 44%,${light} 44% 78%,${accent} 78%)"></span>${t(label)}</button>`).join("")}</div></fieldset>
 <label>${t("ثيم البطاقة|Card theme")}<select id="cardTheme">${Object.entries({
   shelf: "رف الكتب|Bookshelf",
   pattern: "زخارف هندسية|Geometric",
   glow: "تدرّج ناعم|Soft gradient",
   plain: "لون موحّد|Solid",
 })
   .map(([key, label]) => `<option value="${key}">${t(label)}</option>`)
   .join("")}</select></label>
 <label>${t("صورة خلفية خاصة|Custom background image")}<input type="file" accept="image/*" id="cardFile"></label>
 <div id="photoTools"><label>${t("موضع الصورة عموديًا|Vertical position")}<input id="photoPosition" type="range" min="0" max="100"></label>
 <button type="button" id="clearPhoto">${t("إزالة الصورة والعودة للثيم|Remove image and restore theme")}</button></div>
 <small>${t("تتزامن البطاقة وصورتها مع مكتبتك عند تفعيل المزامنة. اترك الاسم فارغًا لاستخدام العنوان الافتراضي.|The card and its photo sync with your library when sync is enabled. Leave the name blank to use the default title.")}</small>
 <p role="alert" class="error"></p>
 <div class="actions"><button class="primary" id="saveTitle">${t("حفظ البطاقة|Save card")}</button><button type="button" id="backTitle">${t("إلغاء|Cancel")}</button><button type="button" id="resetTitle">${t("استعادة الافتراضي|Reset")}</button></div></form>`,
  );
  const form = document.querySelector("#titleEditor"),
    $ = (s) => form.querySelector(s),
    error = $(".error"),
    save = $("#saveTitle");
  function preview() {
    draw($("#titlePreview"), draft, t);
    form
      .querySelectorAll("[data-palette]")
      .forEach((btn) =>
        btn.setAttribute(
          "aria-pressed",
          Number(btn.dataset.palette) === draft.palette,
        ),
      );
    $("#photoTools").hidden = !draft.photo;
    $("#cardTheme").disabled = !!draft.photo;
  }
  function resetInputs() {
    generation++;
    save.disabled = false;
    error.textContent = "";
    $("#librarySite").value = draft.site || "";
    $("#libraryName").value = draft.name;
    $("#cardTheme").value = draft.theme;
    $("#photoPosition").value = draft.position;
    preview();
  }
  resetInputs();
  $("#librarySite").oninput = (e) => (draft.site = e.target.value.trim());
  $("#libraryName").oninput = (e) => {
    draft.name = e.target.value.trim();
    preview();
  };
  $("#cardTheme").onchange = (e) => {
    draft.theme = e.target.value;
    preview();
  };
  $("#photoPosition").oninput = (e) => {
    draft.position = e.target.valueAsNumber;
    preview();
  };
  form.querySelectorAll("[data-palette]").forEach(
    (btn) =>
      (btn.onclick = () => {
        draft.palette = Number(btn.dataset.palette);
        preview();
      }),
  );
  $("#clearPhoto").onclick = () => {
    draft.photo = "";
    draft.position = 50;
    resetInputs();
  };
  $("#resetTitle").onclick = () => {
    draft = { ...defaults, id: draft.id, site: draft.site };
    resetInputs();
  };
  $("#backTitle").onclick = back;
  $("#cardFile").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = "";
    const token = ++generation;
    save.disabled = true;
    error.textContent = t("جارٍ تجهيز الصورة…|Preparing image…");
    try {
      const image = await createImageBitmap(file);
      try {
        if (token !== generation) return;
        const scale = Math.min(1, 2200 / image.width, 1800 / image.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = palettes[draft.palette][1];
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        draft.photo = canvas.toDataURL("image/jpeg", 0.86);
        draft.position = 50;
        $("#photoPosition").value = 50;
        error.textContent = "";
        preview();
      } finally {
        image.close();
      }
    } catch {
      if (token === generation)
        error.textContent = t(
          "تعذّر فتح الصورة. جرّب ملف JPG أو PNG.|Cannot read image. Try JPG or PNG.",
        );
    } finally {
      if (token === generation) save.disabled = false;
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    if (created && !draft.name) {
      save.disabled = false;
      error.textContent = t("أدخل اسم المكتبة|Enter a library name");
      return;
    }
    const next = { ...draft };
    try {
      if (!(await commit(next, base))) {
        error.textContent = t(
          "تغيّرت البطاقة على جهاز آخر. أعد فتح التخصيص لمراجعتها.|Card updated elsewhere. Reopen the editor to review it.",
        );
        save.disabled = false;
        return;
      }
      if (form.isConnected) {
        form.closest("dialog").close();
        created?.(next.id);
      }
    } catch {
      error.textContent = t(
        "تعذّر الحفظ. تحقّق من مساحة المتصفح.|Could not save. Check browser storage.",
      );
      save.disabled = false;
    }
  };
}
