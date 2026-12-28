import { catalogKey } from "./script-search.js";

// An explicit question or a request to synthesize takes precedence over a
// partial catalog hit. Exact names and identifiers are always lookups.
const requests = [
  /^(?:چه|چرا|چگونه|کدام|کدامین|مقایسه|خلاصه|কোন|কী|কি|কেন|কিভাবে|কীভাবে|তুলনা|ব্যাখ্যা|quali|come|perche|quais|como|apa|bagaimana|mengapa|bakit|paano|hangi|jakie|dlaczego|welke|waarom|מה|איך|מדוע|எப்படி|என்ன|എന്താണ്|vì sao|tại sao|kwa nini)(?:\s|$)/u,
  /^(?:ทำไม|อย่างไร|อะไร|請|為什麼|如何|比較|總結)/u,
  /^(?:ما|ماذا|لماذا|لم|كيف|متى|اين|هل|اي|اية|كم|بماذا|ماهي|ماهو|لمَ|ماسبب|قارن|ناقش|وضح|اشرح|فسر|حلل|استنتج|استخلص|لخص|تلخيص|خلاصة|اقترح|رشح|اذكر|بين لي|اوجه|الفرق بين|مقارنة بين|من هو|من هي|من كتب|من الف|من مؤلف|اريد|احتاج|ابحث عن|اعرض لي|كتب عن|مراجع عن|مصادر عن)(?:\s|$)/u,
  /^(?:what|who|whose|which|where|when|why|how|can you|could you|do i|is there|are there|explain|compare|contrast|summari[sz]e|describe|suggest|recommend|find me|tell me|show me|give me|books about|books on|difference between|i want|i need)\b/u,
  /^(?:quel(?:le)?s?|que|qui|qu['’]|comment|pourquoi|combien|ou|quand|est-ce|explique|comparer?|resume[rz]?|recommande|livres sur|je cherche|montre|donne)\b/u,
  /^(?:que|como|cuando|quien(?:es)?|donde|cu[aá]les?|cual|por que|cuanto|explica|compara|resume|recomienda|libros sobre|busco|muestra|dime)\b/u,
  /^(?:was|warum|wann|welche|wie|wer|wieso|vergleiche|o que|porque|por que|quais|resuma|почему|как|какие|что|кто|چرا|چگونه|کیا|क्या|क्यों|कैसे|neden|nasıl)(?:\s|$)/u,
  /^(?:什么|请|为什么|如何|怎样|なぜ|どうして|どの|どんな|왜|어떻게)|(?:ですか|ますか|について教えて|是什么|是什么原因|인가요)$/u,
  /(?:^|\s)(?:التي تتناول|يتحدث عن|تتحدث عن|تتناول موضوع|اوجه الاختلاف|اوجه الشبه|الفرق بين|عن موضوع|do you recommend|can i find|would you recommend)(?:\s|$)/u,
];
const key = catalogKey;
export function asksQuestion(input) {
  const value = key(input);
  if (!value || /^(?:isbn|issn|doi)\b|^[\d\sXx.-]+$|^https?:\/\//i.test(value))
    return false;
  const folded = value
    .normalize("NFD")
    .replace(/\p{Script=Latin}\p{M}+/gu, (c) => c[0]);
  return (
    researchMode(value) !== "answer" ||
    /^(?:احصر|حدد|اجمع|اعرض|list|identify|recense|enumera|من فضلك|ساعدني|هل يمكنك|ما اثر|اسباب|تاثير|العلاقة بين|please|could we|tell us|expliquez|pourriez-vous|me interesa|quisiera)\s/u.test(
      folded,
    ) ||
    /[؟?？¿؛;]/.test(value) ||
    requests.some(
      (r) => r.test(folded) || r.test(value) || r.test(String(input).trim()),
    )
  );
}
export function inferSearch(input, pool, matched) {
  const value = key(input);
  if (!value) return false;
  const explicit = asksQuestion(input);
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

// Use the whole request, including polite preambles and trailing instructions.
export function researchMode(input) {
  const s = key(input)
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Script=Latin}\p{M}+/gu, (c) => c[0])
    .normalize("NFC");
  if (
    /(?:^|[^\p{L}])(?:قارن|قارني|مقارنه|مقارنة|الفرق بين|الاختلاف بين|الفروق بين|اوجه الشبه|compare|comparer|comparaison|difference between|differences between|difference entre|compara|comparar|comparacion|diferencias? entre|contrast|versus|vs|vergleiche|сравни)(?!\p{L})|مقايسه|তুলনা|比較|比较|对比|비교/u.test(
      s,
    )
  )
    return "compare";
  if (
    /(?:^|[^\p{L}])(?:لخص|تلخيص|ملخص|خلاصة|خلاصه|summari[sz]e|summary|resume[rz]?|resumen|sintetiza|zusammenfassung|кратко)(?!\p{L})|خلاصه|সারাংশ|要約|总结|總結|摘要|요약/u.test(
      s,
    )
  )
    return "summary";
  return "answer";
}
