import Dexie from "dexie";
import { seal, unseal, requireValid as check } from "./archive-codec.js";
import { enabled } from "./sync-options.js";

// The sync transport only ever sees explicitly sealed snapshots.
const box = new Dexie("riwaq-sealed-projects");
box.version(1).stores({ packets: "id" });
const max = 12 * 1024 * 1024;
export const vaultLabel = "مشروعات مشفّرة|Encrypted projects";
export function packets(input) {
  check(Array.isArray(input) && input.length <= 64);
  let size = 0;
  return input.map(({ id, body }) => {
    check(typeof id === "string" && /^[a-f0-9-]{36}$/.test(id));
    check(
      typeof body === "string" &&
        (size += body.length) <= max &&
        body.startsWith("UklXQVEw") &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(body) &&
        body.length % 4 === 0,
    );
    return { id, body };
  });
}
export async function snapshot() {
  return packets(await box.packets.toArray());
}
export async function receive(input, alive) {
  const rows = packets(input);
  return box.transaction("rw", box.packets, async () => {
    const all = await snapshot(),
      known = new Set(all.map((row) => row.id));
    const added = [];
    for (const row of rows)
      if (!known.has(row.id)) {
        known.add(row.id);
        added.push(row);
      }
    packets([...all, ...added]);
    if (!alive()) return 0;
    await box.packets.bulkAdd(added);
    check(alive());
    return added.length;
  });
}
function str(value) {
  check(typeof value === "string" && value.length <= 2000000);
  return value;
}
function clean(input) {
  const { name, topic, style, chapters } = input;
  check(
    [0, 1, 2, 3, 4].includes(style) &&
      Array.isArray(chapters) &&
      chapters.length > 0 &&
      chapters.length <= 2000,
  );
  let budget = 50000;
  return {
    name: str(name),
    topic: str(topic),
    review: str(input.review ?? ""),
    style,
    chapters: chapters.map((ch) => {
      check(Array.isArray(ch.sections) && ch.sections.length);
      return {
        title: str(ch.title),
        sections: ch.sections.map((s) => {
          check(Array.isArray(s.cards) && (budget -= s.cards.length + 1) >= 0);
          return {
            title: str(s.title),
            text: str(s.text),
            ...(s.synthesis === undefined
              ? {}
              : { synthesis: str(s.synthesis) }),
            cards: s.cards.map((c) => {
              check(
                [0, 1, 2].includes(c.position) &&
                  typeof c.checked === "boolean",
              );
              const card = {
                ref: str(c.ref),
                quote: str(c.quote),
                locator: str(c.locator),
                note: str(c.note),
                position: c.position,
                checked: c.checked,
              };
              if (c.tint !== undefined) {
                check([0, 1, 2, 3].includes(c.tint));
                card.tint = c.tint;
              }
              if (c.path !== undefined) {
                check(str(c.path).length <= 400);
                card.path = c.path;
              }
              if (c.anchor !== undefined) {
                check(/^[a-f0-9]{12}$/.test(str(c.anchor)));
                card.anchor = c.anchor;
              }
              if (c.hash) {
                check(Number.isSafeInteger(c.page) && c.page > 0);
                Object.assign(card, {
                  hash: str(c.hash),
                  ...(c.pdf === true ? { pdf: true } : {}),
                  page: c.page,
                  ocr: !!c.ocr,
                });
              }
              return card;
            }),
          };
        }),
      };
    }),
  };
}
const fmt = "riwaq-research-1";
export function vault({
  root,
  t,
  el,
  input,
  button,
  db,
  library,
  data,
  download,
  home,
}) {
  const details = el(root, "details", null, { id: "cv" });
  el(details, "summary", t(vaultLabel));
  const pass = input(
    details,
    "كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters",
  );
  pass.type = "password";
  pass.autocomplete = "new-password";
  const state = el(details, "small", "", { role: "status" });
  const alive = () => details.isConnected && details.closest("dialog").open;
  let pending, apply;
  function reset() {
    pending = null;
    if (apply) apply.hidden = true;
    state.textContent = "";
  }
  details.oninput = reset;
  details.closest("dialog").addEventListener(
    "close",
    () => {
      reset();
      pass.value = "";
    },
    { once: true },
  );
  const run = (fn) => async () => {
    if (pass.value.length < 12) {
      pass.focus();
      state.textContent = pass.parentNode.textContent;
      return;
    }
    const fields = [...details.querySelectorAll("button,input,select")];
    fields.forEach((f) => (f.disabled = true));
    try {
      await fn();
    } catch {
      reset();
      state.textContent = t(
        "تحقق من الملف وكلمة المرور|Check file and password",
      );
    } finally {
      fields.forEach((f) => (f.disabled = false));
    }
  };
  if (data) {
    const pack = async () => {
      const file = await seal(
        { format: fmt, library, draft: clean(data) },
        pass.value,
      );
      check(file.size <= 64 * 1024 ** 2);
      return file;
    };
    button(
      details,
      t("تنزيل النسخة المشفّرة|Download encrypted backup"),
      run(async () => {
        const blob = await pack();
        if (alive()) {
          download(blob, "RIWAQ-project.riwaq");
          pass.value = "";
          state.textContent = "✓";
        }
      }),
      "cvDownload",
    );
    if (enabled("projects"))
      button(
        details,
        t("المزامنة|Sync") + " · " + t("إنشاء نسخة|Create a copy"),
        run(async () => {
          const blob = await pack();
          check(blob.size <= max * 0.75);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let s = "";
          for (let i = 0; i < bytes.length; i += 16384)
            s += String.fromCharCode(...bytes.subarray(i, i + 16384));
          const id = crypto.randomUUID();
          check(
            await receive(
              [{ id, body: btoa(s) }],
              () => alive() && enabled("projects"),
            ),
          );
          pass.value = "";
          state.textContent = "✓ " + id.slice(0, 8);
          window.dispatchEvent(new Event("projects-edited"));
        }),
        "cvSend",
      );
    return;
  }
  const file = input(details, "استعادة|Restore");
  file.type = "file";
  file.accept = ".riwaq";
  const preview = async (blob) => {
    reset();
    check(blob && blob.size <= 64 * 1024 ** 2);
    const envelope = await unseal(blob, pass.value);
    if (!alive()) return;
    check(envelope.format === fmt && envelope.library === library);
    pending = clean(envelope.draft);
    state.textContent = pending.name + " · " + pending.chapters.length;
    apply.hidden = false;
  };
  button(
    details,
    t("معاينة النسخة|Preview backup"),
    run(() => preview(file.files[0])),
    "cvPreview",
  );
  apply = button(
    details,
    t("استعادة|Restore") + " · " + t("إنشاء نسخة|Create a copy"),
    run(async () => {
      check(pending && alive());
      const draft = pending;
      await db.transaction("rw", db.drafts, async () => {
        const rows = await db.drafts
          .where("[library+id]")
          .between([library, Dexie.minKey], [library, Dexie.maxKey])
          .toArray();
        if (
          !rows.some((r) => JSON.stringify(clean(r)) === JSON.stringify(draft))
        )
          await db.drafts.add({
            ...draft,
            library,
            id: crypto.randomUUID(),
            revision: crypto.randomUUID(),
          });
        check(alive());
      });
      pass.value = "";
      reset();
      await home();
    }),
    "cvRestore",
  );
  apply.hidden = true;
  if (enabled("projects"))
    snapshot()
      .then((rows) => {
        for (const packet of rows) {
          const line = el(details, "div", null, { className: "rmRow" });
          button(
            line,
            t("معاينة النسخة|Preview backup") + " · " + packet.id.slice(0, 8),
            run(() =>
              preview(
                new Blob([
                  Uint8Array.from(atob(packet.body), (x) => x.charCodeAt(0)),
                ]),
              ),
            ),
          ).className = "cvReceive";
          button(
            line,
            t("حذف|Delete") +
              " · " +
              t("على هذا الجهاز فقط|On this device only"),
            async () => {
              if (confirm(t("حذف|Delete") + "?")) {
                await box.packets.delete(packet.id);
                line.remove();
                reset();
              }
            },
          );
        }
      })
      .catch(() => (state.textContent = t("غير متاح|Unavailable")));
}
