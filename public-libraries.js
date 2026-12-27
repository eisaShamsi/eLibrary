import { norm } from "./formats.js";

const emirates = {
  SH: "الشارقة|Sharjah",
  AD: "أبوظبي|Abu Dhabi",
  DU: "دبي|Dubai",
  AJ: "عجمان|Ajman",
  RAK: "رأس الخيمة|Ras Al Khaimah",
  UAQ: "أم القيوين|Umm Al Quwain",
  FU: "الفجيرة|Fujairah",
};
const ministry = "https://moc.gov.ae/en/creative-centers/";
const spl = "https://shjlib.gov.ae/ar/Content/42/2";
const maktaba = "https://library.dctabudhabi.ae/libraries-locations";
const dubai = "https://dpl.dubaiculture.gov.ae/";
const elia = "https://www.elia.ae/library-directory";
const regions = [
  [
    "SH",
    spl,
    [
      "مكتبة الشارقة العامة · ميدان الثقافة|Sharjah Public Library · Cultural Square",
      "مكتبة الذيد العامة|Al Dhaid Public Library",
      "مكتبة وادي الحلو العامة|Wadi Al Helo Public Library",
      "مكتبة كلباء العامة|Kalba Public Library",
      "مكتبة خورفكان العامة|Khor Fakkan Public Library",
      "مكتبة دبا الحصن العامة|Dibba Al Hisn Public Library",
    ],
    "https://sba.gov.ae/sharjah-libraries/",
  ],
  [
    "SH",
    "https://houseofwisdom.ae/library/",
    ["مكتبة بيت الحكمة|House of Wisdom Library"],
  ],
  [
    "AD",
    maktaba,
    [
      "مكتبة منتزه خليفة|Khalifa Park Library",
      "مكتبة الباهية|Al Bahia Library",
      "مكتبة الوثبة|Al Wathba Library",
      "مكتبة زايد المركزية · العين|Zayed Central Library · Al Ain",
      "مكتبة المرفأ|Al Marfa Library",
    ],
    "https://visitabudhabi.ae/en/things-to-do/culture/libraries-and-learning/libraries",
  ],
  [
    "AD",
    "https://culturalfoundation.ae/childrenslibrary",
    ["مكتبة أبوظبي للأطفال|Abu Dhabi Children’s Library"],
  ],
  [
    "AD",
    "https://www.qasralwatan.ae/en/explore-the-palace/qasr-al-watan-library",
    ["مكتبة قصر الوطن|Qasr Al Watan Library"],
  ],
  [
    "AD",
    ministry + "abu-dhabi-creative-hub/",
    ["مكتبة مركز أبوظبي الثقافي|Abu Dhabi Cultural Center Library"],
  ],
  [
    "AD",
    ministry + "abu-dhabi-creative-hub-al-dhafrah/",
    ["مكتبة مركز الظفرة الثقافي|Al Dhafra Cultural Center Library"],
  ],
  [
    "DU",
    dubai,
    [
      "مكتبة هور العنز|Hor Al Anz Library",
      "مكتبة الطوار|Al Twar Library",
      "مكتبة الراشدية|Al Rashidiya Library",
      "مكتبة المنخول|Al Mankhool Library",
      "مكتبة أم سقيم|Umm Suqeim Library",
      "مكتبة حتا العامة|Hatta Public Library",
      "مكتبة الصفا للفنون والتصميم|Al Safa Art & Design Library",
      "مكتبة الراس · تحقق من إعادة الافتتاح|Al Ras Library · Check reopening status",
    ],
    "https://www.visitdubai.com/en/articles/libraries-in-dubai",
  ],
  [
    "DU",
    "https://www.mbrl.ae/",
    ["مكتبة محمد بن راشد|Mohammed Bin Rashid Library"],
  ],
  [
    "AJ",
    ministry + "ajman-creative-hub-al-jerf/",
    [
      "مكتبة مركز عجمان الثقافي · الجرف|Ajman Cultural Center Library · Al Jerf",
    ],
  ],
  [
    "AJ",
    "https://altibrah.ae/library/مكتبة-الشيخ-راشد-بن-حميد-النعيمي-للثقافة-والعلوم",
    [
      "مكتبة الشيخ راشد بن حميد النعيمي للثقافة والعلوم|Sheikh Rashid bin Humaid Al Nuaimi Library for Culture and Science",
    ],
  ],
  [
    "AJ",
    "https://altibrah.ae/public/library/مكتبة-سالم-بن-عبدالله-آل-حميد-الإسلامية-العامة",
    [
      "مكتبة سالم بن عبدالله آل حميد الإسلامية العامة|Salem bin Abdullah Al Humaid Islamic Public Library",
    ],
  ],
  [
    "RAK",
    ministry + "ras-al-khaimah-creative-hub-suhaim/",
    [
      "مكتبة رأس الخيمة العامة · المركز الثقافي|Ras Al Khaimah Public Library · Cultural Center",
    ],
  ],
  [
    "UAQ",
    ministry + "umm-al-qawain-creative-hub/",
    ["مكتبة مركز أم القيوين الثقافي|Umm Al Quwain Cultural Center Library"],
  ],
  [
    "FU",
    ministry + "al-fujairah-creative-hub/",
    ["مكتبة مركز الفجيرة الثقافي|Fujairah Cultural Center Library"],
  ],
  [
    "FU",
    ministry + "masafi-cultural-center/",
    ["مكتبة مركز مسافي الثقافي|Masafi Cultural Center Library"],
  ],
  [
    "FU",
    "https://www.fdl.ae/en",
    ["مكتبة الفجيرة الرقمية العامة|Fujairah Digital Public Library"],
  ],
  [
    "SH",
    "https://www.schs.ae/ar",
    [
      "مكتبة مدينة الشارقة للخدمات الإنسانية|Sharjah City for Humanitarian Services Library",
    ],
    elia,
  ],
  [
    "SH",
    elia,
    [
      "مكتبة الشيخ عبدالله بن علي المحمود|Sheikh Abdullah Bin Ali Al Mahmoud Library",
    ],
  ],
  [
    "AD",
    "https://www.nla.ae/ar",
    ["الأرشيف والمكتبة الوطنية|National Library and Archives"],
  ],
  [
    "AD",
    "https://zhl.fdf.gov.ae/cgi-bin/koha/opac-main.pl",
    [
      "مكتبة زايد الإنسانية · مؤسسة التنمية الأسرية|Zayed Humanitarian Library · Family Development Foundation",
    ],
    elia,
  ],
  [
    "AD",
    "https://www.smbkc-fg.com/ar",
    [
      "مكتبة جمعية محمد بن خالد آل نهيان لأجيال المستقبل|Mohammed Bin Khalid Al Nahyan Future Generation Society Library",
    ],
    elia,
  ],
  [
    "DU",
    elia,
    [
      "مكتبة غانم غباش|Ghanem Ghubash Library",
      "مكتبة الجامعة البريطانية في دبي · تحقق من شروط الزيارة|British University in Dubai Library · Check visitor access",
    ],
  ],
  [
    "FU",
    "https://www.fscfuj.gov.ae/WebsiteFiles/Reports/518/Table5-3.pdf",
    [
      "مكتبة دبا الفجيرة · سجل إحصائي، تحقق قبل الزيارة|Dibba Fujairah Library · Historical listing, verify before visiting",
    ],
    "https://moc.gov.ae/en/contact/creative-centers/",
  ],
];
export function directory(open, t) {
  open(
    t("المكتبات العامة · الإمارات|Public libraries · UAE"),
    `<div class="directory">
 <div class="pair"><label>${t("الإمارة|Emirate")}<select id="emirate"><option value="">${t("جميع الإمارات|All emirates")}</option></select></label>
 <label>${t("اسم المكتبة أو المنطقة|Library or area")}<input type="search" id="branch" dir="auto"></label></div>
 <small>${t("دليل محلي للفروع. تفتح الروابط مواقع الجهات أو أدلة التعريف للتحقق من الدوام والإعارة. لا يرسل رِواق سجل مقتنياتك.|Local branch directory. Check opening hours and borrowing on the linked sites or directories. Your collection stays private.")}</small>
 <a target="_blank" rel="noreferrer" href="${elia}">${t("دليل جمعية الإمارات للمكتبات والمعلومات|Emirates Library and Information Association directory")} ↗</a><p role="status"></p><section></section></div>`,
  );
  const area = document.querySelector(".directory"),
    select = area.querySelector("select"),
    search = area.querySelector("input"),
    list = area.querySelector("section");
  for (const [id, name] of Object.entries(emirates))
    select.add(new Option(t(name), id));
  const key = (s) => norm(s.normalize("NFC")).replace(/[\s-]/g, "");
  function draw() {
    list.replaceChildren();
    let count = 0;
    for (const [id, name] of Object.entries(emirates)) {
      if (select.value && select.value !== id) continue;
      let group;
      for (const [code, url, branches, source] of regions) {
        if (code !== id) continue;
        for (const title of branches) {
          if (!key(name + " " + title).includes(key(search.value))) continue;
          if (!group) {
            group = document.createElement("div");
            group.innerHTML = `<h3>${t(name)}</h3>`;
            list.append(group);
          }
          const row = document.createElement("div");
          row.innerHTML = `<strong>${t(title)}</strong><a href="${url}" target="_blank" rel="noreferrer">${url === elia ? t("دليل الجمعية|Association directory") : url.endsWith(".pdf") ? t("المصدر PDF|Source PDF") : t("زيارة الموقع|Visit site")} ↗</a>${source ? `<a href="${source}" target="_blank" rel="noreferrer">${t("دليل الجهة|Directory")} ↗</a>` : ""}`;
          if (url === spl) {
            const a = document.createElement("a");
            a.href = "https://catalog.shjlib.gov.ae/" + t("ar|en") + "/";
            a.target = "_blank";
            a.rel = "noreferrer";
            a.textContent = t("فهرس الشارقة|Sharjah catalog") + " ↗";
            row.append(a);
          }
          group.append(row);
          count++;
        }
      }
    }
    area.querySelector("p").textContent = count
      ? t("عدد النتائج|Results") + " · " + count
      : t("لا توجد نتائج، جرّب اسماً آخر|No matches. Try another name");
  }
  search.oninput = select.onchange = draw;
  draw();
}
