import { foldScript } from "./script-search.js";
// Concept families include related terms, not claims of equivalence.
const families = `عقلانية rationalism rationalisme racionalismo
تجريبية empiricism empirisme empirismo
واقعية realism realisme realismo
مثالية idealism idealisme idealismo
وجودية existentialism existentialisme existencialismo
تخطيط تخطيطية تخطيطا planificación planificação планирования 計劃 计划 planning planification planificación planeamiento 計画 规划 برنامه‌ریزی পরিকল্পনা योजना Planung pianificazione planejamento планирование planlama 規劃 계획 תכנון perancangan perencanaan ആസൂത്രണം திட்டமிடல் pagpaplano การวางแผน mipango planning planowanie
استراتيجي استراتيجيا راهبردی استراتژیک কৌশলগত रणनीतिक strategisch strategische strategischen strategico strategica стратегическое стратегического stratejik strategis strategik אסטרטגי 전략적 strategiczne στρατηγικός estratégico إستراتيجية استراتيجية استراتيجيات strategic strategy strategies stratégique stratégie estratégico estratégica estrategia 戦略 战略 راهبرد استراتژی কৌশল रणनीति Strategie strategia estratégia стратегия strateji 戰略 전략 אסטרטגיה strategi തന്ത്രം உத்தி estratehiya กลยุทธ์ mkakati strategie
وطني وطنية وطنيا قومي قومية national nationale nationales nationalen nacional nazionale nacionais государственное национальное национального ملی জাতীয় राष्ट्रीय 国家 國家 국가 לאומי nasional ulusal millî milli pambansa ദേശീയ தேசிய แห่งชาติ kitaifa krajowe narodowe
الأندلس أندلسي أندلسية andalusia andalus andalousie andalucia
تاريخ تاريخية history historical histoire historia 歴史 历史 इतिहास تاریخ تاریخچه ইতিহাস इतिहास Geschichte storia história sejarah история tarih 歷史 历史 歴史 역사 היסטוריה ചരിത്രം வரலாறு kasaysayan ประวัติศาสตร์ historia geschiedenis dzieje
حضارة حضارات civilization civilisation civilizacion 文明
اقتصاد اقتصادية economics economy economie economia 経済 经济 اقتصاد অর্থনীতি अर्थशास्त्र Wirtschaft economia экономика ekonomi 經濟 经济 経済 경제 כלכלה സാമ്പത്തികശാസ്ത്രം பொருளாதாரம் ekonomiya เศรษฐศาสตร์ uchumi economie ekonomia
تجارة تجارية trade commerce comercio 貿易
بحر بحار بحرية ملاحة maritime navigation seafaring maritimo
لؤلؤ لآلئ لؤلؤة pearls pearling pearl perles perlas
إمارات إماراتي إماراتية uae emirates emirats emiratos
شارقة sharjah charjah
دبي dubai dubay
تعليم تدريس تربية تربوي learning teaching education pedagogy pedagogie educacion enseñanza 教育 शिक्षा آموزش تحصیلات শিক্ষা शिक्षा Bildung istruzione educação образование eğitim 教育 교육 חינוך pendidikan വിദ്യാഭ്യാസം கல்வி edukasyon การศึกษา elimu onderwijs edukacja
طفل أطفال طفولة صغار children child childhood enfance enfants infancia niños 児童
نفس سيكولوجيا psychology psychologie psicologia روانشناسی মনোবিজ্ঞান मनोविज्ञान Psychologie psicologia психология psikoloji 心理學 心理学 심리학 פסיכולוגיה psikologi മനശ്ശാസ്ത്രം உளவியல் sikolohiya จิตวิทยา saikolojia psychologie psychologia
قلق توتر anxiety anxiete ansiedad
طب طبية medicine medical medecine medicina 医学 پزشکی চিকিৎসা चिकित्सा Medizin medicina медицина tıp 醫學 医学 의학 רפואה perubatan kedokteran വൈദ്യശാസ്ത്രം மருத்துவம் medisina การแพทย์ tiba geneeskunde medycyna
صحة صحية health sante salud
بيئة بيئية ecology environment environnement ecologie ambiente ecologia
مناخ climate climat clima 気候 气候 氣候 기후 Klima klimaat климат klimat জলবায়ু जलवायु اقلیم iklim مناخی
تغير تغيرات تغيير change changes changement changements cambio cambios 変動 变化 變化 변화 изменение পরিবর্তন परिवर्तन تغییر
طاقة energy energie energia energía énergie Energie энергия 能源 エネルギー 에너지 শক্তি ऊर्जा انرژی energi
زراعة زراعية farming agriculture agricultura
مياه ماء water eau agua acqua água wasser вода 水 물 জল পানি पानी آب woda
فضاء كون فلك نجوم astronomy astronomie astronomia cosmos universe 宇宙
رياضيات حساب mathematics math mathematiques matematicas 数学 ریاضیات গণিত गणित Mathematik matematica matemática математика matematik 數學 수학 מתמטיקה matematika ഗണിതം கணிதம் คณิตศาสตร์ hisabati wiskunde matematyka
ذكاء intelligence inteligencia Intelligenz интеллект বুদ্ধিমত্তা هوش बुद्धिमत्ता 智能 知能
اصطناعي صناعي artificial artificielle künstliche искусственный কৃত্রিম مصنوعی कृत्रिम 人工
حاسوب كمبيوتر حوسبة computing computer informatique computacion
برمجة programming programmation programacion
فلسفة فلسفي فلسفية philosophy philosophie filosofia 哲学 فلسفه দর্শন दर्शन Philosophie filosofia философия felsefe 哲學 哲学 철학 פילוסופיה falsafah filsafat തത്ത്വചിന്ത தத்துவம் pilosopiya ปรัชญา falsafa filosofie filozofia
اجتماع اجتماعية sociology sociologie sociologia
سياسة سياسي سياسية politics political politique politica
قانون تشريع قوانين law legislation droit derecho حقوق قانون আইন कानून Recht diritto direito право hukuk 法律 법률 משפט undang-undang hukum നിയമം சட்டம் batas กฎหมาย sheria wet prawo
عمارة معماري معمارية architecture arquitectura
فن فنون فنية art arts arte artes
أدب أدبي أدبية literature litterature literatura 文学 ادبیات সাহিত্য साहित्य Literatur letteratura literatura литература edebiyat 文學 文学 문학 ספרות sastera sastra സാഹിത്യം இலக்கியம் panitikan วรรณกรรม fasihi literatuur
رواية روايات روائي novel novels roman romans novela novelas 小説
شعر قصائد قصيدة ديوان poetry poems poesie poesia 詩 شعر কবিতা कविता Poesie Dichtung poesia поэзия şiir 詩歌 诗歌 시집 שירה puisi കവിത கவிதை tula กวีนิพนธ์ ushairi poëzie poezja
سيرة تراجم سير biography biographies biographie biografia
ترجمة ترجمات translation traduction traduccion 翻訳
لغة لغات لسانيات linguistics language langues linguistique lengua linguistica
مكتبة مكتبات library libraries bibliotheque bibliotecas biblioteca 図書館 کتابخانه গ্রন্থাগার লাইব্রেরি पुस्तकालय Bibliothek biblioteca библиотека kütüphane 圖書館 图书馆 도서관 ספרייה perpustakaan ഗ്രന്ഥശാല நூலகம் aklatan ห้องสมุด maktaba bibliotheek biblioteka
سفر رحلات رحلة travel voyages viajes
دين أديان religion religions
إسلام إسلامي إسلامية islam islamic islamique islamica
تراث موروث heritage patrimoine patrimonio
جليد ice glace hielo 氷 冰
ذوبان melting melt fonte deshielo
حرارة temperature temperatura 温度
ارتفاع ترتفع rise rising hausse aumento
أسباب سبب يسبب بسبب نتيجة cause causes because raison razones causa causas 原因
حروب حرب war wars guerre guerras guerra
علم علوم বিজ্ঞান विज्ञान Wissenschaft scienza ciência наука bilim 科學 科学 과학 מדע sains വിജ്ഞാനം அறிவியல் agham วิทยาศาสตร์ sayansi wetenschap nauka science sciences ciencia`;
const fold = (s) =>
  foldScript(
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[أآإٱ]/g, "ا")
      .replace(/[\u064b-\u065f\u0670ـ]/g, "")
      .replace(/\p{Script=Latin}\p{M}*/gu, (c) =>
        c.normalize("NFD").replace(/\p{M}/gu, ""),
      ),
  );
const stem = (s) => fold(s).replace(/^(?:وال|ال)(?=\p{Script=Arabic}{3})/u, "");
const concepts = new Map();
for (const line of families.split("\n")) {
  const words = [...new Set(line.trim().split(/\s+/).map(stem))];
  for (const word of words) concepts.set(word, words);
}
const stop = new Set(
  `ما ماذا هل اين اي علم من التي الذي عن في على الى بين و كيف اريد لدي عندي املك املكها مكتبي مكتبتي ابحث اعرض لي اهم افضل تتناول تتحدث حول موضوع يخص هذا هذه كتاب كتب مراجع مصادر اعمال بحث لبحث بحثي قائمة مراجع اقترح تنصحني بقراءتها قارن مقارنة
کتاب‌های کتابهایی زمینه کدامند دربارهٔ behandeln besprechen আলোচনা বিষয় নিয়ে গুলি
احصر حصرا اعرض حدد اجمع تناقش يناقش موضوع مدار تتحدث تتضمن تتعلق تتناول list identify discussing address dealing recense recenser traitent abordent enumera enumere tratan abordan اسباب سبب causes cause causa causas raison razones فضلك يمكنك لخص تلخيص ملخص خلاصة قارن مقارنة اوجه فرق فروق اختلاف شبه اشرح وضح لماذا متى بماذا ناقش يتناول تتناول تحدث اعطني مصادر مراجع حول احدث لي
please why how when where who can could you explain summarize summarise summary discuss difference differences between versus vs contrast with to tell give
ocurre con quelles quelle quel pourquoi comment quand qui explique expliquez comparez comparer comparaison entre resume resumer por favor como cuando donde explica compara comparar resumen diferencias diferencia
what which do i have my in on about of and for are is the a an show me find books book library references suggest compare recommend reading list
چه کدام چرا چگونه کتاب کتابها درباره مورد من دارم داریم کنید است های در به و را از
কোন কোনটি কী কি বই সম্পর্কে আমার আছে নিয়ে বলুন খুঁজুন
क्या कौन किताबें पुस्तकें के में पर बारे मुझे बताओ
welche bücher über zu wie was warum libri quali sul sobre livros quais какие книги про почему hakkında kitaplar hangi apa buku tentang
je l d quels quelles les des sur dans ma de du la le un une et livres livre quels que tengo libros sobre mi en los las el y acerca del biblioteca bibliotheque`
    .split(/\s+/)
    .map(stem),
);
const words =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|[\p{L}\p{N}\p{M}\u200c\u200d]+/gu;
const tokens = (s) =>
  Array.from(s.replace(/[\u200c\u200d]/g, "").matchAll(words), (m) =>
    stem(m[0]),
  );
// Split only fully understood compounds. Unknown names must survive intact.
const compounds = [...concepts.keys()]
  .filter((w) => /[\p{Script=Han}\p{Script=Thai}]/u.test(w))
  .sort((a, b) => b.length - a.length);
function splitCompound(word) {
  if (concepts.has(word) || !/[\p{Script=Han}\p{Script=Thai}]/u.test(word))
    return [word];
  const parts = [];
  let rest = word;
  while (rest) {
    const part = compounds.find((k) => rest.startsWith(k));
    if (!part) return [word];
    parts.push(part);
    rest = rest.slice(part.length);
  }
  return parts;
}
export function question(input, semantic = true, custom = "") {
  const topic = semantic
    ? input
        .replace(/^(?:请|为什么|如何|怎样|なぜ|どうして|比较|总结)+/u, "")
        .replace(
          /(?:ですか|ますか|について教えて|是什么|について要約)[？?。]*$/u,
          "",
        )
    : input;
  const raw = (
    semantic ? tokens(topic).flatMap(splitCompound) : tokens(topic)
  ).filter((w) => w !== "ai" || !/ai[- ]je/i.test(input));
  const terms = [
    ...new Set(
      raw
        .filter((w) => w && !stop.has(w))
        .map((w) =>
          semantic &&
          w.startsWith("و") &&
          concepts.has(w.slice(1)) &&
          !concepts.has(w)
            ? w.slice(1)
            : w,
        ),
    ),
  ];
  const unique = terms.length ? terms : [...new Set(raw.filter(Boolean))];
  // A bilingual question must not require the same concept twice.
  const familiesSeen = new Set();
  const keys = unique.filter((k) => {
    const group = semantic && concepts.get(k);
    if (
      !group ||
      !["تخطيط", "استراتيجي", "وطني", "تاريخ", "مناخ", "مياه", "طاقة"].includes(
        group[0],
      )
    )
      return true;
    if (familiesSeen.has(group)) return false;
    familiesSeen.add(group);
    return true;
  });
  const lookup = new Map(),
    expanded = new Set();
  function add(word, key) {
    if (!lookup.has(word)) lookup.set(word, key);
    if (!keys.includes(word)) expanded.add(word);
  }
  for (const k of keys) add(k, k);
  if (semantic) {
    for (const k of keys) for (const w of concepts.get(k) || []) add(w, k);
    if (keys.length)
      for (const w of tokens(custom).filter((w) => w && !stop.has(w)))
        add(w, keys[0]);
  }
  return {
    keys,
    lookup,
    expanded: [...expanded],
    cjk: [...lookup.keys()].filter((w) =>
      /[\p{Script=Han}\p{Script=Thai}]/u.test(w),
    ),
  };
}
export function evidence(q) {
  const found = new Map(),
    proofs = new Map();
  let best, support;
  function scan(text, field, weight, page = 0, ocr = false) {
    if (!text) return;
    // Only count concepts that fit together in one quotable passage.
    const cite = page || field === "notes" || field === "contents";
    const recent = new Map();
    for (const match of String(text).matchAll(words)) {
      let word = stem(match[0]);
      if (
        !q.lookup.has(word) &&
        word.startsWith("و") &&
        q.lookup.has(word.slice(1))
      )
        word = word.slice(1);
      const candidates = q.lookup.has(word)
        ? [word]
        : q.cjk.length && /[\p{Script=Han}\p{Script=Thai}]/u.test(word)
          ? q.cjk
              .filter((k) => word.includes(k))
              .sort((a, b) => word.indexOf(a) - word.indexOf(b))
          : [];
      for (const token of candidates) {
        const key = q.lookup.get(token),
          direct = token === key,
          value = weight + (direct ? 5 : 0);

        // Keep UTF-16 offsets into the source, even for a concept within a compound.
        const offset = token === word ? -1 : match[0].indexOf(token);
        const proof = {
          key,
          text: String(text),
          field,
          page,
          ocr,
          from: match.index + Math.max(0, offset),
          to:
            match.index +
            (offset < 0 ? match[0].length : offset + token.length),
          value,
          direct,
        };
        if (cite) {
          recent.delete(key);
          recent.set(key, proof);
          for (const [k, p] of recent) {
            if (proof.to - p.from <= 290) break;
            recent.delete(k);
          }
          if (recent.size && recent.size >= (support?.coverage || 0)) {
            const first = recent.values().next().value;
            const rank =
              recent.size * 1000 +
              weight * 10 +
              [...recent.values()].filter((p) => p.direct).length * 3 -
              (proof.to - first.from) / 100;
            if (!support || rank > support.rank)
              support = {
                ...first,
                coverage: recent.size,
                rank,
                end: proof.to,
                concepts: [...recent.keys()],
              };
          }
        }
        if ((found.get(key) || 0) >= value) continue;
        found.set(key, value);
        proofs.set(key, proof);
        if (!best || best.value < value) best = proof;
      }
    }
  }
  function result() {
    if (!best) return;
    return {
      best,
      support,
      coverage: found.size,
      proofs: [...proofs.values()],
      score: [...found.values()].reduce((a, b) => a + b, 0),
    };
  }
  return { scan, result };
}

// Rank co-occurring title terms by cosine similarity of their record sets.
// Suggestions never silently widen a query.
export function contextTerms(q) {
  const stats = new Map();
  let total = 0;
  return {
    observe(b, matched) {
      const seen = new Set();
      if (matched) total++;
      for (const m of [b.title, b.work, b.series]
        .filter(Boolean)
        .join(" ")
        .matchAll(words)) {
        const key = stem(m[0]);
        if (
          key.length < 2 ||
          seen.has(key) ||
          stop.has(key) ||
          q.lookup.has(key) ||
          !/[\p{L}]/u.test(key)
        )
          continue;
        seen.add(key);
        if (!stats.has(key)) stats.set(key, { name: m[0], n: 0, hits: 0 });
        const s = stats.get(key);
        s.n++;
        if (matched) s.hits++;
      }
    },
    top() {
      return [...stats.values()]
        .filter((s) => s.hits >= 2)
        .map((s) => ({ ...s, score: s.hits / Math.sqrt(total * s.n) }))
        .sort((a, b) => b.score - a.score || b.hits - a.hits)
        .slice(0, 6);
    },
  };
}

// Stable local concept keys for connecting annotations across languages.
export function memoryTerms(text) {
  const result = new Map();
  for (const raw of tokens(text.slice(0,4000))) {
    for (const term of splitCompound(raw)) {
      if (!term || stop.has(term) || /^\d+$/.test(term)) continue;
      const family = concepts.get(term);
      if (!family && term.length < 3 && !/[\p{Script=Han}\p{Script=Thai}]/u.test(term)) continue;
      result.set(family?.[0] || term, term);
      if (result.size>=100) return result;
    }
  }
  return result;
}
