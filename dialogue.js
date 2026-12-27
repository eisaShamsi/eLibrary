import { norm } from "./formats.js";
import { researchMode } from "./search-intent.js";
import { question } from "./semantic.js";

// Keep the prior subject and record ids only for this home view. Always
// resolve the ids against the current library, never reuse old book objects.
export function followUp(text, previous) {
  if (!previous?.ids.length) return;
  const s = norm(text)
    .replace(/[؟?!.]+$/, "")
    .trim();
  const pair =
    /(?:اول (?:كتابين|اثنين|مرجعين)|الاول والثاني|بينهما|first two|both of them|deux premiers|dos primeros)/u.test(
      s,
    );
  const compare = researchMode(s) === "compare";
  const summary = researchMode(s) === "summary";
  const pointer =
    /(?:منها|منهم|فيها|بينها|بينهم|عنها|هذين|هذه الكتب|لخصها|قارنها|المراجع السابقة|these|them|those|of the results|ces livres|lesquels|entre eux|estos libros|de ellos|estas obras)/u.test(
      s,
    );
  const extend =
    /^(?:وماذا عن|ماذا عن|وما عن|what about|how about|et pour|et sur|y sobre|y en)\s+/iu;
  const unread = /(?:غير المقروء|لم اقرا|unread|non lus|sin leer)/u.test(s);
  if (
    !(
      (compare || summary) &&
      previous.selected?.length &&
      /(?:المختار|المحدد|selected|sélectionn|seleccionad)/iu.test(s)
    ) &&
    !pair &&
    !pointer &&
    !extend.test(s) &&
    !/^(?:لخص|قارن|compare|summarize|resume|compara|resumen|غير المقروءة فقط|unread only)$/u.test(
      s,
    )
  )
    return;
  const extra = extend.test(s) ? s.replace(extend, "") : "";
  const chosen =
    previous.selected?.length &&
    /(?:المختار|المحدد|selected|sélectionn|seleccionad)/iu.test(s);
  return {
    topic: [previous.topic, extra].filter(Boolean).join(" ").slice(-320),
    extra,
    ids: chosen
      ? previous.selected
      : pair
        ? previous.ids.slice(0, 2)
        : previous.ids,
    unread,
    mode:
      compare || s.startsWith("قارن")
        ? "compare"
        : summary || s.startsWith("لخص")
          ? "summary"
          : "answer",
  };
}

// A flag for manual review, not a factual verdict. Require shared subject
// terms before comparing polarity or numeric values in the same unit.
export function evidenceReview(sources) {
  const rows = sources.map(({ text }) => {
    const words = question(text).keys.filter(
      (k) => k.length > 2 && !/\p{N}/u.test(k),
    );
    const values = new Map();
    for (const m of norm(text).matchAll(
      /(\d+(?:[.,]\d+)?)\s*(%|٪|km|kg|°c|كلم|كم|متر|عاما|سنة|years?|ans|años)(?!\p{L})/gu,
    ))
      values.set(m[2].replace("٪", "%"), m[1]);
    return {
      words,
      values,
      negative:
        /(?:^|\s)(?:لا|لم|ليس|ليست|لن|not|never|no|pas|jamais|nunca)(?:\s|$)/iu.test(
          text,
        ),
    };
  });
  const pairs = [];
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      if (sources[i].b === sources[j].b) continue;
      const a = rows[i],
        b = rows[j],
        shared = a.words.filter((w) => b.words.includes(w));
      if (!shared.length) continue;
      const different = [...a.values].some(
        ([unit, value]) => b.values.has(unit) && value !== b.values.get(unit),
      );
      pairs.push({
        ref: "[" + (i + 1) + "] ↔ [" + (j + 1) + "]",
        shared: shared.slice(0, 4),
        flag: different || (shared.length >= 2 && a.negative !== b.negative),
      });
    }
  return pairs.sort((a, b) => Number(b.flag) - Number(a.flag)).slice(0, 5);
}
