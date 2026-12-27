import { norm } from "./formats.js";

// An explicit question or a request to synthesize takes precedence over a
// partial catalog hit. Exact names and identifiers are always lookups.
const requests = [
  /^(?:ما|ماذا|لماذا|لم|كيف|متى|اين|هل|اي|اية|كم|بماذا|ماهي|ماهو|لمَ|ماسبب|قارن|ناقش|وضح|اشرح|فسر|حلل|استنتج|استخلص|لخص|تلخيص|خلاصة|اقترح|رشح|اذكر|بين لي|اوجه|الفرق بين|مقارنة بين|من هو|من هي|من كتب|من الف|من مؤلف|اريد|احتاج|ابحث عن|اعرض لي|كتب عن|مراجع عن|مصادر عن)(?:\s|$)/u,
  /^(?:what|who|whose|which|where|when|why|how|can you|could you|do i|is there|are there|explain|compare|contrast|summari[sz]e|describe|suggest|recommend|find me|tell me|show me|give me|books about|books on|difference between|i want|i need)\b/u,
  /^(?:quel(?:le)?s?|que|qui|qu['’]|comment|pourquoi|combien|ou|quand|est-ce|explique|comparer?|resume[rz]?|recommande|livres sur|je cherche|montre|donne)\b/u,
  /^(?:que|como|cuando|quien(?:es)?|donde|cu[aá]les?|cual|por que|cuanto|explica|compara|resume|recomienda|libros sobre|busco|muestra|dime)\b/u,
  /^(?:was|warum|wann|welche|wie|wer|wieso|vergleiche|o que|porque|por que|quais|resuma|почему|как|какие|что|кто|چرا|چگونه|کیا|क्या|क्यों|कैसे|neden|nasıl)(?:\s|$)/u,
  /^(?:什么|请|为什么|如何|怎样|なぜ|どうして|どの|どんな|왜|어떻게)|(?:ですか|ますか|について教えて|是什么|是什么原因|인가요)$/u,
  /(?:^|\s)(?:التي تتناول|يتحدث عن|تتحدث عن|تتناول موضوع|اوجه الاختلاف|اوجه الشبه|الفرق بين|عن موضوع|do you recommend|can i find|would you recommend)(?:\s|$)/u,
];
const key = (s) => norm(String(s || "").normalize("NFC")).replace(/\s+/g, " ");
export function asksQuestion(input) {
  const value = key(input);
  if (!value || /^(?:isbn|issn|doi)\b|^[\d\sXx.-]+$|^https?:\/\//i.test(value))
    return false;
  const folded = value
    .normalize("NFD")
    .replace(/\p{Script=Latin}\p{M}+/gu, (c) => c[0]);
  return /[؟?？¿؛;]/.test(value) || requests.some((r) => r.test(folded));
}
export function inferSearch(input, pool, matched) {
  const value = key(input);
  if (!value) return false;
  const explicit = asksQuestion(value);
  if (
    !explicit &&
    (matched || value.split(" ").length < 3 || /\d|https?:\/\//.test(value))
  )
    return false;
  return !pool.some((b) =>
    [
      "title",
      "work",
      "author",
      "translator",
      "publisher",
      "series",
      "isbn",
      "barcode",
    ].some((field) => b[field] && key(b[field]) === value),
  );
}
