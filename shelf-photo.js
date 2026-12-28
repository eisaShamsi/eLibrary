import { startGuide, gaps } from "./visual-guide.js";
import { detectSpines } from "./spine-detection.js";

// Normalized horizontal bounds are independent of display size, zoom and UI direction.
export function boundsOf(box, width) {
  return [0, 1].map((i) =>
    Math.round(((box.top[i] + box.bottom[i]) * 500) / width),
  );
}
export function estimate(spans, width) {
  if (!spans.length || !width || spans.some((s) => !s)) return null;
  let end = 0,
    used = 0;
  for (const [l, r] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (l < end || r <= l || r > 1000) return null;
    used += r - l;
    end = r;
  }
  return {
    remaining: Math.round(((1000 - used) * width) / 100) / 10,
    mean: Math.round((used * width) / 100 / spans.length),
  };
}
// Coarse normalized RGB differences. Suppress a global exposure/color shift.
export function difference(a, b) {
  const cols = 32,
    rows = 12,
    offset = [0, 0, 0],
    out = [];
  for (let i = 0; i < cols * rows; i++)
    for (let c = 0; c < 3; c++)
      offset[c] += (b[4 * i + c] - a[4 * i + c]) / (cols * rows);
  for (let x = 0; x < cols; x++) {
    let hits = 0;
    for (let y = 0; y < rows; y++) {
      const start = 4 * (y * cols + x);
      if (offset.some((d, c) => Math.abs(b[start + c] - a[start + c] - d) > 38))
        hits++;
    }
    if (hits >= 4) out.push(x);
  }
  return out;
}
function canvas(width, height) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}
function signature(c) {
  const ctx = canvas(32, 12).getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(c, 0, 0, 32, 12);
  return ctx.getImageData(0, 0, 32, 12).data;
}
export async function preparePhoto(source, spans, manual = false) {
  const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
  const c = canvas(
    Math.max(1, Math.round(source.width * scale)),
    Math.max(1, Math.round(source.height * scale)),
  );
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  if (manual && spans.length) {
    const boxes = detectSpines(ctx.getImageData(0, 0, c.width, c.height));
    if (boxes.length === spans.length)
      spans = boxes.map((b) => boundsOf(b, c.width));
  }
  const blob = await new Promise((resolve) =>
    c.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw Error("photo");
  return { blob, spans, signature: signature(c), calibrated: false };
}
const path = (s) => JSON.stringify(s.parts.map((p) => p.normalize("NFC")));
const records = (db, s) =>
  db.photos.where("[library+path]").equals([s.library, path(s)]);
export async function storePhoto(db, s, data) {
  const owner = await db.sessions.get(s.id);
  if (!owner || owner.library !== s.library || path(owner) !== path(s))
    throw Error("session");
  if (data.id != null) {
    const saved = await db.photos.get(data.id);
    if (saved?.session !== s.id) throw Error("photo");
    await db.photos.update(data.id, {
      spans: data.spans,
      calibrated: data.calibrated,
    });
    return;
  }
  const ids = await records(db, s).primaryKeys();
  await db.photos.add({
    ...data,
    library: s.library,
    path: path(s),
    session: s.id,
    time: Date.now(),
  });
  await db.photos.bulkDelete(ids.slice(0, -1));
}
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}
function button(label, handler, cls) {
  const b = el("button", cls, label);
  b.type = "button";
  b.onclick = handler;
  return b;
}
export function shelfPictures({
  db,
  shelf,
  level,
  rail,
  t,
  signal,
  hit,
  config,
  selected,
}) {
  const books = shelf.books;
  const caption = t("صورة الرف|Shelf photo"),
    remove = t("إزالة صورة الرف|Remove shelf photo"),
    before = t("السابق|Previous");
  const panel = el("div", "photoPanel"),
    stage = el("div", "photoStage"),
    tools = el("div", "photoTools"),
    status = el("small", "photoStatus");
  status.setAttribute("role", "status");
  const input = el("input");
  input.type = "file";
  input.accept = "image/*";
  input.hidden = true;
  const pick = button(caption, () => input.click(), "photoPick");
  const pair = el("div", "shelfPair");
  rail.replaceWith(pair);
  pair.append(rail, panel);
  panel.append(stage, tools, status, input);
  let history = [],
    data,
    prior,
    index = 0,
    editing = false,
    serial = 0;
  const current = () => !signal.aborted && level.isConnected;
  function fail() {
    status.textContent = t("تعذّر الحفظ|Save failed");
  }
  function draw() {
    panel.querySelector(".liveLocator button")?.click();
    level.plan = null;
    level.jump?.querySelector("b")?.remove();
    serial++;
    stage.replaceChildren();
    tools.replaceChildren();
    status.textContent = "";
    const src = data || prior;
    if (!src) {
      tools.append(pick);
      return;
    }
    const wrap = el("div", "photoFrame");
    wrap.dir = "ltr";
    stage.append(wrap);
    const img = el("img");
    img.alt = caption;
    function display(n, photo) {
      const url = URL.createObjectURL(photo.blob);
      n.onload = n.onerror = () => URL.revokeObjectURL(url);
      n.src = url;
    }
    wrap.append(img);
    display(img, src);
    if (!data) stage.prepend(el("small", null, before));
    const mark = (root, l, r, cls) => {
      const band = el("span", cls);
      band.style.left = l / 10 + "%";
      band.style.width = (r - l) / 10 + "%";
      root.append(band);
      return band;
    };
    const stats = el("small", "visualMeasure");
    const locate = button(
      t("بحث بالكاميرا|Scan with camera"),
      () => {
        startGuide({
          panel,
          signal,
          t,
          img,
          span: data.spans[index],
          title: books[index].title,
        });
      },
      "findSpine",
    );
    const focus = () => {
      panel.querySelector(".liveLocator button")?.click();
      locate.hidden =
        !data?.spans[index] || (selected() === null && !hit(books[index]));
      if (!locate.hidden)
        locate.textContent =
          t("بحث بالكاميرا|Scan with camera") + " · " + books[index].title;
      wrap
        .querySelectorAll(".spineFocus,.spineGuide")
        .forEach((n) => n.remove());
      if (!data) return;
      data.spans.forEach((span, i) => {
        if (!span) return;
        const active = editing
          ? i === index
          : selected() !== null
            ? i === selected()
            : hit(books[i]);
        if (active || editing) {
          const band = mark(
            wrap,
            ...span,
            active ? "spineFocus" : "spineGuide",
          );
          band.textContent = String(i + 1);
        }
      });
      stats.textContent = "";
      if (data.calibrated && config) {
        const estimateNow = estimate(data.spans, config.width);
        if (!estimateNow)
          stats.textContent = t("مراجعة|Review") + " · " + caption;
        else {
          const mm =
            data.spans[index] &&
            Math.round(
              ((data.spans[index][1] - data.spans[index][0]) * config.width) /
                100,
            );
          stats.textContent =
            "≈ " +
            t("متوسط سُمك الكتاب|Average book thickness") +
            " " +
            estimateNow.mean +
            " mm · " +
            t("المساحة المتبقية|Free space") +
            " " +
            estimateNow.remaining +
            " cm" +
            (mm ? " · #" + (index + 1) + " ≈ " + mm + " mm" : "");
        }
      }
    };
    level.refreshPhoto = () => {
      if (!editing) {
        index = selected() ?? index;
        focus();
      }
    };
    focus();
    if (editing) {
      const select = el("select", "photoBook");
      select.setAttribute("aria-label", t("العنوان|Title"));
      books.forEach((b, i) =>
        select.add(new Option(i + 1 + " · " + b.title, i)),
      );
      const sides = [t("يسار|Left"), t("يمين|Right")].map((name, i) => {
        const label = el("label", null, name);
        const slider = el("input");
        slider.type = "range";
        slider.min = 0;
        slider.max = 1000;
        slider.dir = "ltr";
        slider.step = 1;
        slider.oninput = () => {
          const bounds = data.spans[index] || [0, 1000];
          bounds[i] = i
            ? Math.max(bounds[0] + 1, +slider.value)
            : Math.min(bounds[1] - 1, +slider.value);
          data.spans[index] = bounds;
          slider.value = bounds[i];
          focus();
        };
        label.append(slider);
        return { label, slider };
      });
      const change = () => {
        select.value = String(index);
        const span = data.spans[index] || [0, 1000];
        sides.forEach(({ slider }, i) => (slider.value = span[i]));
        focus();
      };
      select.onchange = () => {
        index = Number(select.value);
        change();
      };
      const calibration = el("label"),
        tick = el("input");
      tick.type = "checkbox";
      tick.checked = data.calibrated;
      tick.onchange = () => {
        data.calibrated = tick.checked;
        focus();
      };
      calibration.append(
        tick,
        " " + t("تُظهر الصورة كامل عرض الرف|Photo covers the full shelf width"),
      );
      if (books.length) {
        tools.append(
          select,
          ...sides.map((s) => s.label),
          button(t("مسح التحديد|Clear selection"), () => {
            data.spans[index] = null;
            change();
          }),
          calibration,
          stats,
        );
        change();
      }
      const save = button(
        t("حفظ الآن|Save now"),
        async () => {
          if (data.calibrated && books.length && !estimate(data.spans, 1)) {
            fail();
            return;
          }
          if (
            !confirm(
              caption +
                " · " +
                t("على هذا الجهاز فقط|On this device only") +
                "?",
            )
          )
            return;
          save.disabled = true;
          try {
            const copy = {
              id: data.id,
              blob: data.blob,
              signature: data.signature,
              spans: data.spans,
              calibrated: data.calibrated,
            };
            await db.transaction("rw", db.sessions, db.photos, () =>
              storePhoto(db, shelf, copy),
            );
            await reload();
          } catch {
            fail();
            save.disabled = false;
          }
        },
        "photoSave",
      );
      tools.append(save, button(t("إلغاء|Cancel"), reload));
      return;
    }
    tools.append(stats, locate);
    if (data?.calibrated && config) {
      level.plan = () => {
        wrap.querySelectorAll(".fitGap").forEach((n) => n.remove());
        level.jump.querySelector("b")?.remove();
        if (!level.need.validity.valid) return;
        const fits = gaps(data.spans, config.width, level.need.valueAsNumber);
        for (const gap of fits) mark(wrap, ...gap, "fitGap");
        if (fits.length) {
          const max = Math.max(
            ...fits.map(([l, r]) => Math.floor(((r - l) * config.width) / 100)),
          );
          level.jump.append(
            el(
              "b",
              null,
              " ✓ " + t("المساحة المتبقية|Free space") + " ≈ " + max + " mm",
            ),
          );
        }
      };
      level.plan();
    }
    if (data)
      tools.append(
        button(
          t("تعديل|Edit"),
          () => {
            editing = true;
            data = structuredClone(data);
            draw();
          },
          "photoEdit",
        ),
      );
    tools.append(pick);
    if (prior && data) {
      const compare = button(
        before,
        () => {
          if (stage.children.length > 1) {
            stage.lastElementChild.remove();
            stage.querySelectorAll(".changeBand").forEach((n) => n.remove());
            status.textContent = "";
            return;
          }
          const other = el("div", "photoFrame");
          other.dir = "ltr";
          const old = el("img");
          old.alt = before;
          display(old, prior);
          other.append(old);
          stage.append(other);
          const changes = difference(prior.signature, data.signature);
          for (const x of changes)
            for (const frame of [wrap, other])
              mark(frame, (x * 1000) / 32, ((x + 1) * 1000) / 32, "changeBand");
          status.textContent =
            t("تغيّرات محتملة|Possible changes") +
            " · " +
            changes.length +
            " / 32";
        },
        "photoCompare",
      );
      tools.append(compare);
    }
    tools.append(
      button(
        remove,
        async () => {
          if (!confirm(remove + " · " + history.length + "?")) return;
          try {
            await db.photos.bulkDelete(history.map((r) => r.id));
            await reload();
          } catch {
            fail();
          }
        },
        "photoRemove",
      ),
    );
  }
  async function reload() {
    const ticket = ++serial;
    try {
      history = await records(db, shelf).reverse().limit(2).toArray();
      if (!current() || ticket !== serial) return;
      data = history.find((h) => h.session === shelf.id);
      prior = history.find((h) => h !== data);
      editing = false;
      index = selected() ?? Math.max(0, books.findIndex(hit));
      draw();
    } catch {
      fail();
    }
  }
  input.onchange = async () => {
    const f = input.files[0];
    input.value = "";
    if (!f) return;
    const ticket = ++serial;
    try {
      const source = await createImageBitmap(f);
      let next;
      try {
        next = await preparePhoto(
          source,
          books.map(() => null),
          true,
        );
      } finally {
        source.close();
      }
      if (!current() || ticket !== serial) return;
      data = next;
      editing = true;
      draw();
    } catch {
      fail();
    }
  };
  void reload();
}
