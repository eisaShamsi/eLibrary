import Dexie from "dexie";
import "./title.css";

const db = new Dexie("eLibraryAppearance");
db.version(1).stores({ cards: "id" });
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
  palette: 0,
  theme: "shelf",
  photo: "",
  position: 50,
};
let saved = (await db.cards.get(1).catch(() => null)) || defaults;
function draw(el, card, t) {
  const [, dark, light, accent] = palettes[card.palette];
  el.querySelector(".libraryName").textContent =
    card.name || t("مكتبتي|My library");
  el.dataset.design = card.photo ? "photo" : card.theme;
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
  document.title = saved.name ? saved.name + " · eLibrary" : "eLibrary";
}
export function editTitle(open, t, back) {
  let draft = { ...saved },
    generation = 0;
  open(
    t("بطاقة عنوان المكتبة|Library title card"),
    `
 <form id="titleEditor">
 <div class="hero" id="titlePreview"><b class="libraryName"></b></div>
 <label>${t("اسم المكتبة|Library name")}<input id="libraryName" dir="auto" maxlength="120" placeholder="${t("مكتبة بيت الرميثي|The family library")}"></label>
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
 <small>${t("تُحفظ البطاقة في هذا المتصفح فقط. اترك الاسم فارغًا لاستخدام العنوان الافتراضي.|This card is saved in this browser only. Leave the name blank to use the default title.")}</small>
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
    $("#libraryName").value = draft.name;
    $("#cardTheme").value = draft.theme;
    $("#photoPosition").value = draft.position;
    preview();
  }
  resetInputs();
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
    draft = { ...defaults };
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
    const next = { ...draft };
    try {
      await db.cards.put(next);
      saved = next;
      showTitle(t);
      if (form.isConnected) form.closest("dialog").close();
    } catch {
      error.textContent = t(
        "تعذّر الحفظ. تحقّق من مساحة المتصفح.|Could not save. Check browser storage.",
      );
      save.disabled = false;
    }
  };
}
