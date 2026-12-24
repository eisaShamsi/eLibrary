import { norm } from "./formats.js";
// A small offline subject authority. A shared broad class alone isn't
// enough to conclude that two books discuss the same subject.
const topics = [
  "الذكاء الاصطناعي|Artificial intelligence|تعلم الالة|تعلم الاله|machine learning|deep learning|ai",
  "علوم الحاسوب|Computing|حاسوب|كمبيوتر|computer science|برمجة|programming|software",
  "الأمن السيبراني|Cybersecurity|امن المعلومات|cyber security|information security",
  "الرياضيات|Mathematics|رياضيات|math|algebra|جبر",
  "الفيزياء|Physics|فيزياء|quantum|كمومية",
  "الكيمياء|Chemistry|كيمياء",
  "علم الفلك|Astronomy|فلك|فضاء|space|astronomical",
  "الجيولوجيا|Geology|جيولوجيا|علوم الارض",
  "البيئة|Environment|بيئة|مناخ|climate|ecology",
  "الطب|Medicine|طب|طبية|medical|health|صحة",
  "علم النفس|Psychology|نفسي|نفسية|psychological",
  "الفلسفة|Philosophy|فلسفة|philosophical",
  "علم الاجتماع|Sociology|اجتماع|مجتمع|society",
  "التربية والتعليم|Education|تربية|تعليم|تدريس|teaching|learning",
  "الاقتصاد|Economics|اقتصاد|economy|economic",
  "الاستثمار|Investment|استثمار|investing|investments",
  "المال|Finance|التمويل|مالية|financial|money",
  "الإدارة|Management|ادارة|managing|business|اعمال",
  "القيادة|Leadership|قيادة|leaders",
  "التسويق|Marketing|تسويق",
  "القانون|Law|قانون|legal|تشريع",
  "السياسة|Politics|سياسة|سياسية|political|دبلوماسية|diplomacy",
  "العلاقات الدولية|International relations|international affairs",
  "التاريخ|History|تاريخ|تاريخية|historical|histories",
  "الحضارة|Civilization|حضارات|civilizations|civilisation",
  "الآثار|Archaeology|اثار|اثري|archaeological|archeology",
  "الجغرافيا|Geography|جغرافيا|جغرافية",
  "الخرائط|Cartography|خرائط|اطلس|atlas|maps",
  "الرحلات|Travel|رحلة|رحلات|travels|journey|exploration",
  "التراث|Heritage|تراث|folklore|فولكلور",
  "العمارة|Architecture|عمارة|معمار|مباني|architectural",
  "الفنون|Arts|الفن|art|فن|painting|رسم",
  "التصوير|Photography|تصوير|photographs",
  "الشعر|Poetry|شعر|شاعر|poems|poet",
  "الأدب|Literature|ادب|literary",
  "اللغة العربية|Arabic language|النحو|صرف|arabic grammar",
  "اللغويات|Linguistics|لسانيات|علم اللغة",
  "الترجمة|Translation|ترجمة|translating",
  "الإسلام|Islam|اسلام|اسلامي|اسلامية|islamic|muslim",
  "القرآن|Quran|قران|koran|quranic|تفسير القران",
  "الفقه|Jurisprudence|فقه|فتاوى|fiqh",
  "السيرة النبوية|Prophet Muhammad|حياة الرسول|prophet mohammed",
  "المكتبات|Libraries|مكتبات|مكتبة|library|فهرسة|cataloging",
  "الزراعة|Agriculture|زراعة|farming",
  "النفط|Oil|بترول|نفط|petroleum",
  "الملاحة|Navigation|ملاحة|بحرية|maritime|seafaring|sailing",
  "اللؤلؤ|Pearls|لؤلؤ|pearl|pearling|غوص اللؤلؤ",
  "الصقارة|Falconry|صقور|صقر|falcons",
  "الصحراء|Desert|صحراء|deserts|ربع الخالي|empty quarter",
  "الإمارات|United Arab Emirates|امارات|uae|emirates|الامارات العربية المتحدة|trucial states|الامارات المتصالحة",
  "أبوظبي|Abu Dhabi|ابو ظبي",
  "دبي|Dubai",
  "الشارقة|Sharjah",
  "عمان|Oman|عماني|عمانية|omani|مسقط|muscat",
  "الخليج|Gulf|خليج|خليجي|خليجية|arabian gulf|persian gulf",
  "الجزيرة العربية|Arabian Peninsula|شبه الجزيرة العربية|arabia",
  "السعودية|Saudi Arabia|نجد|الحجاز|saudi",
  "البحرين|Bahrain",
  "الكويت|Kuwait",
  "قطر|Qatar",
  "العراق|Iraq|عراق|iraqi|بلاد الرافدين|mesopotamia",
  "مصر|Egypt|egyptian",
  "فلسطين|Palestine|palestinian",
  "الأندلس|Andalusia|اندلس|al andalus",
  "الصين|China|صين|chinese",
  "الهند|India|هند|indian",
  "اليابان|Japan|يابان|japanese",
];
const regions = new Set(
  topics.slice(topics.findIndex((t) => t.startsWith("الإمارات|"))),
);
const generic = new Set([
  "التاريخ",
  "التراث",
  "الأدب",
  "السفر",
  "التربية والتعليم",
  "الفنون",
  "الطب",
  "الرحلات",
  "الإسلام",
  "الإدارة",
  "السياسة",
]);
const clean = (v) =>
  norm(v)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const dictionary = topics.map((line) => [line, line.split("|").map(clean)]);
function subjects(raw) {
  const s = " " + clean(raw) + " ";
  const plain = s.replace(/ (?:و?ال|وال)(?=[ء-ي]{3})/g, " ");
  return dictionary
    .filter(([, terms]) =>
      terms.some(
        (k) => s.includes(" " + k + " ") || plain.includes(" " + k + " "),
      ),
    )
    .map(([line]) => line);
}
export function compareIntent(s) {
  const text = clean(s);
  return /(?:عرب|arabic)/.test(text) && /(?:ان[جكغ]ليز|english)/.test(text);
}
function language(b) {
  const tag = clean(b.language);
  if (/^(ar|ara|arabic|عربي|عربية|العربية|العربي)( |$)/.test(tag)) return "ar";
  if (/^(en|eng|english|(?:ال)?ان[جكغ]ليزي?ة?)( |$)/.test(tag)) return "en";
  if (tag && !/^(unknown|غير محدد)$/.test(tag)) return "";
  const title = b.title || "";
  const a = title.match(/[ء-ي]/g)?.length || 0,
    e = title.match(/[a-z]/gi)?.length || 0;
  return a > e ? "ar" : e > a ? "en" : "";
}
export const description = (b) =>
  [b.title, b.work, b.series, b.contents?.slice(0, 220)]
    .filter(Boolean)
    .join(". ")
    .slice(0, 420);
export function similarity(a, b) {
  let result = 0;
  for (let i = 0; i < a.length; i++) result += a[i] * b[i];
  return result;
}
function profile(b, i, vectors) {
  const subjectsByTitle = subjects([b.title, b.work, b.series].join(" "));
  return {
    b,
    lang: language(b),
    title: new Set(subjectsByTitle),
    topics: new Set([
      ...subjectsByTitle,
      ...subjects(b.contents?.slice(0, 4000)),
    ]),
    vec: vectors?.[i],
    ddc: norm(b.ddc).match(/^\d{3}(?:\.\d+)?/)?.[0],
    lcc: norm(b.lcc)
      .match(/^[a-z]{1,3}\s*\d+(?:\.\d+)?/)?.[0]
      ?.replace(/ /g, ""),
  };
}
export function compare(rows, vectors, question = "") {
  const books = rows.map((b, i) => profile(b, i, vectors));
  const wanted = subjects(question.replace(/اللغة العربية/g, ""));
  const ar = books.filter((p) => p.lang === "ar"),
    en = books.filter((p) => p.lang === "en");
  const pairs = [],
    matched = new Set();
  for (const a of en) {
    const choices = [];
    if (matched.has("en:" + clean(a.b.title))) continue;
    matched.add("en:" + clean(a.b.title));
    for (const b of ar) {
      const shared = [...a.topics].filter((topic) => b.topics.has(topic));
      if (
        wanted.length &&
        !wanted.some((k) => a.topics.has(k) || b.topics.has(k))
      )
        continue;
      const common = shared.filter(
        (topic) => a.title.has(topic) || b.title.has(topic),
      );
      const code =
        a.ddc && a.ddc === b.ddc && !/^\d00$/.test(a.ddc)
          ? "DDC " + a.ddc
          : a.lcc && a.lcc === b.lcc
            ? "LCC " + a.lcc.toUpperCase()
            : "";
      const sim = vectors ? similarity(a.vec, b.vec) : 0;
      const sameWork = a.b.work && clean(a.b.work) === clean(b.b.work);
      const specific = common.some((k) => !generic.has(k.split("|")[0]));
      const differentPlaces =
        [...a.title].some((k) => regions.has(k)) &&
        [...b.title].some((k) => regions.has(k)) &&
        !common.some((k) => regions.has(k));
      if (!sameWork && differentPlaces) continue;
      if (!code && !sameWork && !specific && common.length < 2 && sim < 0.74)
        continue;
      if (
        !code &&
        !sameWork &&
        common.length === 1 &&
        regions.has(common[0]) &&
        sim < 0.71
      )
        continue;
      if (
        vectors &&
        !sameWork &&
        !code &&
        sim < (common.length > 1 ? 0.52 : 0.64)
      )
        continue;
      const score =
        (sameWork ? 6 : 0) +
        (code ? 3 : 0) +
        common.length +
        shared.length * 0.2 +
        Math.max(0, sim) * 4;
      choices.push({ en: a.b, ar: b.b, shared, code, score, sim, sameWork });
    }
    choices.sort((x, y) => y.score - x.score);
    let added = 0;
    for (const option of choices) {
      const id = JSON.stringify([
        clean(option.en.title),
        clean(option.ar.title),
      ]);
      if (matched.has(id)) continue;
      matched.add(id);
      pairs.push(option);
      if (++added === 2) break;
    }
  }
  const frequencies = new Map();
  for (const pair of pairs)
    for (const topic of pair.shared)
      frequencies.set(topic, (frequencies.get(topic) || 0) + 1);
  return {
    leading: [...frequencies].sort((a, b) => b[1] - a[1]).slice(0, 4),
    ar: ar.length,
    en: en.length,
    pairs: pairs.sort((a, b) => b.score - a.score),
  };
}
