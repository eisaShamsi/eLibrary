import { catalogKey } from "./script-search.js";
import { countText } from "./regional.js";

export const storage = (id) => "riwaq.homeShelves.v1." + id;
const sep = " › ";
export function parts(path) {
  const values = path.split(sep);
  return values.length === 3 && values.every((v) => v.trim() === v && v)
    ? values
    : ["", "", path];
}
export function read(id) {
  return shelfRows(JSON.parse(localStorage.getItem(storage(id)) || "[]"));
}
export function shelfRows(rows) {
  if (
    !Array.isArray(rows) ||
    rows.length > 50000 ||
    new Set(rows.map((r) => r?.path)).size !== rows.length ||
    new Set(rows.map((r) => r?.code)).size !== rows.length ||
    rows.some(
      (r) =>
        !r?.path ||
        typeof r.path !== "string" ||
        r.path.length > 30000 ||
        r.limit > 100000 ||
        !Number.isSafeInteger(r.limit) ||
        r.limit < 0 ||
        !/^RQS-[a-f0-9-]{36}$/.test(r.code),
    )
  )
    throw Error("Invalid shelf registry");
  return new Map(rows.map((r) => [r.path, r]));
}
export function lookupShelf(id, code) {
  return [...read(id).values()].find((r) => r.code === code)?.path;
}
export function catalog(rows, registry) {
  const shelves = new Map();
  for (const r of registry.values()) shelves.set(r.path, { ...r, books: [] });
  for (const row of rows) {
    const path = String(row.location || "");
    if (!shelves.has(path)) shelves.set(path, { path, limit: 0, books: [] });
    shelves.get(path).books.push(row);
  }
  return shelves;
}
export function suggestShelves(form, rows, id) {
  const list = document.createElement("datalist");
  list.id = "homeShelfOptions";
  const names = new Set(rows.map((r) => r.location).filter(Boolean));
  try {
    for (const path of read(id).keys()) names.add(path);
  } catch {
    /* Editing must remain available even if local storage is unavailable. */
  }
  for (const name of names) list.append(new Option(name, name));
  form.elements.location.setAttribute("list", list.id);
  form.append(list);
}

export function homeShelves({
  id,
  library,
  rows,
  panel,
  t,
  openCopy,
  batch,
  inventory,
  eye,
  fail,
  menu,
  active,
}) {
  const title = "رفوف المنزل|Home shelves";
  const capacity = t("السعة بالبطاقات|Capacity in records"),
    none = t("بلا موقع|No location");
  const room = t("الغرفة|Room"),
    cabinet = t("الخزانة|Cabinet"),
    label = t("رف|Shelf");
  const save = t("حفظ|Save"),
    print = t("طباعة|Print"),
    remove = t("حذف|Delete");
  const free = t("مساحة متاحة|Free space"),
    over = t("تجاوز السعة|Over capacity");
  const find = t("بحث|Search"),
    move = t("نقل المقتنى|Move item");
  const create = t("رف جديد|New shelf");
  const registry = read(id);
  let shelves = catalog(rows, registry),
    query = "";
  const control = (parent, tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  };
  function button(parent, text, fn, key) {
    const btn = control(parent, "button", text);
    btn.type = "button";
    if (key) btn.id = key;
    btn.onclick = async () => {
      if (!active() || !btn.isConnected) return;
      btn.disabled = true;
      try {
        await fn();
      } catch {
        fail();
      } finally {
        btn.disabled = false;
      }
    };
    return btn;
  }
  function field(parent, name, key, type = "text") {
    const wrap = control(parent, "label", name);
    const input = control(wrap, "input");
    input.type = type;
    input.id = key;
    input.dir = "auto";
    return input;
  }
  function persist(path, limit, drop = false) {
    const map = read(id);
    if (JSON.stringify(map.get(path)) !== JSON.stringify(registry.get(path)))
      throw Error("Shelf changed");
    const value = {
      path,
      limit,
      code: map.get(path)?.code || "RQS-" + crypto.randomUUID(),
    };
    if (drop) map.delete(path);
    else map.set(path, value);
    localStorage.setItem(storage(id), JSON.stringify([...map.values()]));
    if (drop) registry.delete(path);
    else registry.set(path, value);
    shelves = catalog(rows, registry);
    return value;
  }
  function view() {
    panel(title, '<section id="homeShelves"></section>');
    const root = document.getElementById("homeShelves");
    control(root, "strong", library);
    control(
      root,
      "small",
      capacity + " · " + t("على هذا الجهاز فقط|On this device only"),
    );
    return root;
  }
  const name = (path) => path || none;
  function meter(parent, s) {
    const line = control(
      parent,
      "span",
      countText(s.books.length) +
        (s.limit
          ? " / " +
            countText(s.limit) +
            " · " +
            (s.limit < s.books.length ? over : free) +
            " " +
            countText(Math.abs(s.limit - s.books.length))
          : ""),
    );
    if (s.limit) {
      const bar = control(parent, "progress");
      bar.max = s.limit;
      bar.value = Math.min(s.books.length, s.limit);
      bar.setAttribute("aria-label", capacity);
      if (s.books.length > s.limit) line.className = "overLimit";
    }
  }
  function overview() {
    const root = view();
    const nav = control(root, "div", null, "rackActions");
    button(nav, create, () => settings(), "rackNew");
    button(nav, t("جرد الرفوف|Shelf inventory"), () => inventory());
    const input = field(
      root,
      t(
        "بحث بالعنوان أو المؤلف أو الرقم الدولي|Search by title, author or ISBN",
      ),
      "rackFind",
      "search",
    );
    input.value = query;
    const result = control(root, "div");
    function draw() {
      result.replaceChildren();
      const key = catalogKey(query);
      const groups = new Map();
      for (const s of shelves.values()) {
        const hits = key
          ? s.books.filter((b) =>
              catalogKey(
                [b.title, b.author, b.isbn, b.callNumber].join(" "),
              ).includes(key),
            )
          : [];
        if (key && !hits.length && !catalogKey(name(s.path)).includes(key))
          continue;
        const [r, c, n] = parts(s.path);
        const group = JSON.stringify([r, c]);
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push({ s, r, c, n, hits });
      }
      if (!groups.size) control(result, "p", t("لا نتائج|No results"));
      for (const group of groups.values()) {
        const { r, c } = group[0];
        const rack = control(result, "section", null, "bookRack");
        control(rack, "h3", r ? [r, c].join(sep) : t("المكان|Location")).dir =
          "auto";
        for (const { s, n, hits } of group) {
          const item = button(rack, "", () => detail(s.path));
          item.className = "rackShelf";
          control(item, "strong", name(n)).dir = "auto";
          meter(item, s);
          const bars = control(item, "span", null, "shelfSpines");
          bars.setAttribute("aria-hidden", "true");
          for (const b of s.books.slice(0, 24)) control(bars, "i");
          for (const b of hits.slice(0, 3))
            control(item, "small", b.title).dir = "auto";
        }
      }
    }
    input.oninput = () => {
      query = input.value;
      draw();
    };
    draw();
    button(root, t("العودة للمزيد|Back to More"), menu);
  }
  function settings(path) {
    const root = view();
    const inputs = path
      ? []
      : [room, cabinet, label].map((l, i) => field(root, l, "rackPart" + i));
    for (const input of inputs) input.maxLength = 100;
    if (path) control(root, "h3", path).dir = "auto";
    const max = field(root, capacity, "rackLimit", "number");
    max.min = 1;
    max.max = 100000;
    max.value = shelves.get(path)?.limit || "";
    const msg = control(root, "p");
    msg.setAttribute("role", "status");
    button(
      root,
      save,
      () => {
        for (const input of inputs) {
          input.setCustomValidity(
            input.value.trim() && !input.value.includes("›")
              ? ""
              : t("ناقص أو غير صالح|Invalid or incomplete"),
          );
          if (!input.reportValidity()) return;
        }
        if (!max.reportValidity()) return;
        const key = path || inputs.map((i) => i.value.trim()).join(sep);
        if (!path && shelves.has(key)) {
          msg.textContent = t("تكرار محتمل|Possible duplicates") + " · " + key;
          return;
        }
        persist(key, Number(max.value));
        query = "";
        detail(key);
      },
      "rackSave",
    );
    if (path && registry.has(path) && !shelves.get(path).books.length)
      button(
        root,
        remove,
        () => {
          if (confirm(remove + " · " + path + "?")) {
            persist(path, 0, true);
            overview();
          }
        },
        "rackDrop",
      );
    button(root, t("إلغاء|Cancel"), () => (path ? detail(path) : overview()));
  }
  async function labels(s) {
    const trigger = document.getElementById("rackPrint");
    const { toCanvas } = await import("qrcode");
    if (!active() || !trigger?.isConnected) return;
    const code = s.code || persist(s.path, s.limit).code;
    panel(title, '<div id="labels"></div>');
    const box = document.getElementById("labels");
    const card = control(box, "div");
    control(card, "b", s.path).dir = "auto";
    const canvas = control(card, "canvas");
    await toCanvas(canvas, code, { width: 168, margin: 4 });
    if (!active() || !box.isConnected) return;
    canvas.setAttribute("aria-label", "QR");
    control(card, "small", code).dir = "ltr";
    button(box.parentNode, print, () => window.print(), "rackPaper");
    button(box.parentNode, t("رفوف المنزل|Home shelves"), overview);
  }
  function detail(path) {
    const root = view(),
      s = shelves.get(path);
    control(root, "h3", name(path)).dir = "auto";
    meter(root, s);
    const nav = control(root, "div", null, "rackActions");
    button(nav, t("رفوف المنزل|Home shelves"), overview, "rackBack");
    if (path) {
      button(nav, capacity, () => settings(path), "rackEdit");
      button(nav, print + " QR", () => labels(s), "rackPrint");
      button(
        nav,
        t("جرد الرفوف|Shelf inventory"),
        () => inventory(path),
        "rackAudit",
      );
      button(
        nav,
        t("استيراد من صورة رف|Import from shelf photo"),
        () => eye(parts(path)),
        "rackEye",
      );
    }
    if (!s.books.length) return;
    const input = field(root, find, "rackBook", "search");
    const pick = control(root, "div", null, "rackPick");
    const all = field(pick, t("تحديد الكل|Select all"), "rackAll", "checkbox");
    const total = control(all.parentNode, "bdi");
    const list = control(pick, "div");
    const dest = control(root, "select");
    dest.id = "rackDest";
    dest.setAttribute("aria-label", move);
    dest.append(new Option(move, ""));
    for (const key of shelves.keys())
      if (key && key !== path) dest.append(new Option(key, key));
    const msg = control(root, "p");
    msg.setAttribute("role", "status");
    const chosen = new Set();
    const apply = button(
      root,
      move,
      async () => {
        const key = dest.value;
        if (!chosen.size || !shelves.has(key) || key === path || !key) return;
        if (!confirm(msg.textContent + "?")) return;
        await batch([...chosen].map((b) => [b, { location: key }]));
      },
      "rackMove",
    );
    let matches;
    function count() {
      const target = shelves.get(dest.value),
        n = chosen.size;
      const after = target ? target.books.length + n : 0;
      apply.disabled = !n || !dest.value;
      msg.textContent =
        name(path) +
        " → " +
        (dest.value || "…") +
        " · " +
        countText(n) +
        (dest.value && target.limit
          ? " · " +
            countText(after) +
            " / " +
            countText(target.limit) +
            (after > target.limit ? " · " + over : "")
          : "");
      all.checked = matches.length > 0 && n === matches.length;
      all.indeterminate = n > 0 && !all.checked;
    }
    function draw() {
      const q = catalogKey(input.value);
      matches = s.books.filter(
        (b) =>
          !q ||
          catalogKey(
            [b.title, b.author, b.isbn, b.callNumber].join(" "),
          ).includes(q),
      );
      list.replaceChildren();
      total.textContent = " (" + countText(matches.length) + ")";
      let offset = 0;
      function more() {
        const end = Math.min(matches.length, offset + 80);
        for (; offset < end; offset++) {
          const b = matches[offset];
          const line = control(list, "div", null, "rackLine");
          const cb = control(line, "input");
          cb.type = "checkbox";
          cb.setAttribute("aria-label", b.title);
          cb.checked = chosen.has(b);
          cb.onchange = () => {
            if (cb.checked) chosen.add(b);
            else chosen.delete(b);
            count();
          };
          button(
            line,
            [
              b.title,
              b.author,
              b.edition,
              b.part,
              b.callNumber,
              b.serial,
              b.syncId?.slice(0, 8),
            ]
              .filter(Boolean)
              .join(" · "),
            () => openCopy(b),
          ).dir = "auto";
        }
        if (offset < matches.length) {
          const next = button(list, t("عرض المزيد|Show more"), () => {
            next.remove();
            more();
          });
        }
      }
      more();
      count();
    }
    input.oninput = () => {
      chosen.clear();
      draw();
    };
    all.onchange = () => {
      chosen.clear();
      if (all.checked) for (const b of matches) chosen.add(b);
      draw();
    };
    dest.onchange = count;
    draw();
  }
  overview();
}
