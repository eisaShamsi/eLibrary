import "./monitor.css";
const strings = {
  start: "استلم الخادم الدفعة|Batch received",
  scan: "فُحص كتاب|Book checked",
  failed: "تعذّر البحث|Lookup failed",
  retry: "إعادة محاولة الاتصال بالمصادر|Retrying sources",
  done: "اكتمل الفحص|Scan complete",
  collected: "استلم الجهاز النتائج|Results collected",
};
export function monitor(host, t, load, share) {
  const en = t("0|1") === "1",
    locale = en ? "en" : "ar-AE-u-nu-latn";
  const date = (ms) =>
    new Date(ms).toLocaleString(locale, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  const duration = (s) =>
    s < 60
      ? Math.round(s) + t(" ث| s")
      : s < 3600
        ? Math.ceil(s / 60) + t(" د| min")
        : (s / 3600).toFixed(1) + t(" ساعة| h");
  host.classList.add("cloudWatch");
  host.innerHTML = `<div class="watchHead"><b>${t("مراقبة الصيانة السحابية|Cloud maintenance")}</b><button type="button" class="watchRefresh">↻ ${t("تحديث|Refresh")}</button></div>
 <div class="watchLine" role="status"></div><div class="watchBody"></div>
 <div class="watchTools" hidden><button type="button" class="watchCreate"></button><button type="button" class="watchRevoke">${t("إلغاء رابط المتابعة|Revoke link")}</button></div><div class="watchCode"></div>
 <details><summary>${t("سجل العمليات · آخر ٣٠ حدثًا|Activity · last 30 events")}</summary><ol></ol></details>
 <small class="watchNote"></small>`;
  const find = (s) => host.querySelector(s),
    line = find(".watchLine"),
    tools = find(".watchTools"),
    code = find(".watchCode"),
    create = find(".watchCreate"),
    revoke = find(".watchRevoke");
  let loading = false,
    lastJob,
    sharing = false,
    lastTime;
  function draw(s) {
    if (
      !Number.isInteger(s.total) ||
      !Number.isInteger(s.done) ||
      !Array.isArray(s.events)
    )
      throw Error();
    const finished = s.done === s.total;
    const age = Math.max(0, (Date.now() - s.last) / 1000);
    const stale = !finished && age > 180;
    const state = s.local
      ? t("آخر تقرير محفوظ|Last saved report")
      : s.applied
        ? t("استُلمت النتائج|Collected")
        : finished
          ? t("اكتمل الفحص على الخادم|Server scan complete")
          : stale
            ? t("تأخّر نشاط الخادم|Activity delayed")
            : s.retries
              ? t("يعيد المحاولة|Retrying")
              : s.done
                ? t("الخادم يعمل|Running")
                : t("بانتظار أول نتيجة|Queued");
    line.dataset.warn = stale || s.retries ? "yes" : "no";
    line.textContent =
      state +
      " · " +
      t("آخر نشاط منذ |Last activity ") +
      duration(age) +
      t("| ago");
    const metrics = [
      ["إجمالي الدفعة|Batch total", s.total],
      ["تم فحصها|Checked", s.done],
      ["المتبقي|Remaining", s.total - s.done],
      ["كتب لها أغلفة مرشّحة|Books with cover candidates", s.covers],
      ["حقول لها نتائج|Fields matched", s.fields],
      ["تعذّر فحصها|Failed", s.failed],
      ["أغلفة حُفظت|Covers saved", s.applied?.covers ?? s.saved?.covers ?? "—"],
      [
        "حقول استُكملت|Fields saved",
        s.applied?.fields ?? s.saved?.fields ?? "—",
      ],
      [
        "الوقت المتبقي تقديريًا|Time left (est.)",
        finished ? "0" : !s.eta || stale || s.retries ? "—" : duration(s.eta),
      ],
    ];
    const percent = finished
      ? 100
      : Math.min(99.9, Math.floor((1000 * s.done) / s.total) / 10);
    find(".watchBody").innerHTML =
      `<div class="watchBar"><strong dir="ltr">${percent}%</strong><progress max="${s.total}" value="${s.done}" aria-label="${t("نسبة الإنجاز|Progress")}"></progress></div>
  <dl>${metrics.map(([label, value], i) => `<div><dt>${t(label)}</dt><dd>${i === 8 || value === "—" ? value : Number(value)}</dd></div>`).join("")}</dl>
  <small>${t("آخر نشاط|Last activity")} · ${date(s.last)}</small>
  <small>${s.partial ? t("بدأت الدفعة قبل التحديث. إحصاءات المطابقات جزئية.|Batch started before this update. Match counts are partial.") : ""} ${t("تُحفظ النتائج عند عودة الجهاز المُرسِل. تظهر الأعداد النهائية للحفظ على الهاتف بعد الاستلام.|The sending device saves results on return. Final saved counts appear on the phone after collection.")}</small>`;
    find("ol").innerHTML = s.events
      .map(
        (e) =>
          `<li><time>${date(e.time)}</time><span>${t(Object.hasOwn(strings, e.event) ? strings[e.event] : strings.scan)} · ${Number(e.at)}${e.fields ? " · " + t("حقول |Fields ") + Number(e.fields) : ""}${e.covers ? " · " + t("غلاف مرشّح|Cover candidate") : ""}</span></li>`,
      )
      .join("");
    find(".watchNote").textContent = s.local
      ? t("تقرير الدفعة الأخيرة|Last batch report")
      : t(
          "تحديث كل ١٥ ثانية · ينتهي في |Refreshes every 15 seconds · expires ",
        ) + date(s.expires);
    if (!s.shared && code.querySelector("canvas")) code.replaceChildren();
    if (lastJob !== s.id) {
      code.replaceChildren();
      lastJob = s.id;
    }
    tools.hidden = !share || (!!s.local && !s.shared);
    create.hidden = !!s.local;
    create.textContent = s.shared
      ? t("إنشاء رابط بديل|Replace link")
      : t("متابعة من الهاتف|Monitor on phone");
    revoke.hidden = !s.shared;
  }
  async function update() {
    if (loading || sharing || !host.isConnected) return;
    loading = true;
    try {
      const value = await load();
      if (!value) {
        for (const sel of [".watchBody", "ol", ".watchNote"])
          find(sel).replaceChildren();
        line.textContent = t(
          "لا توجد دفعة متاحة أو انتهت صلاحية الرابط|No batch available or link expired",
        );
        tools.hidden = true;
        code.replaceChildren();
        return;
      }
      draw(value);
      lastTime = Date.now();
    } catch {
      line.dataset.warn = "yes";
      line.textContent =
        t("تعذّر الاتصال|Connection unavailable") +
        (lastTime ? " · " + t("آخر تحديث |Last update ") + date(lastTime) : "");
    } finally {
      loading = false;
    }
  }
  async function link(remove) {
    if (sharing || loading) return;
    sharing = true;
    const job = lastJob;
    try {
      const url = await share(job, remove);
      code.replaceChildren();
      if (!remove) {
        const qr = await import("qrcode");
        const canvas = document.createElement("canvas");
        await qr.default.toCanvas(canvas, url, { width: 204, margin: 3 });
        canvas.setAttribute("aria-label", t("رمز متابعة الدفعة|Batch QR"));
        const help = document.createElement("small");
        help.textContent = t(
          "امسح الرمز بكاميرا الهاتف. الرابط خاص بهذه الدفعة ويعرض الإحصاءات فقط لكل من يملكه. إنشاء بديل يبطل السابق.|Scan with the phone camera. Anyone with this link can view only this batch’s statistics. Replacing revokes the old link.",
        );
        const copy = document.createElement("button");
        copy.type = "button";
        copy.textContent = t("نسخ رابط القراءة فقط|Copy read-only link");
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(url);
            copy.textContent = t("نُسخ الرابط|Copied");
          } catch {
            const input = document.createElement("input");
            input.readOnly = true;
            input.value = url;
            code.append(input);
            input.select();
          }
        };
        code.append(canvas, help, copy);
      } else code.textContent = t("أُلغي الرابط|Link revoked");
    } catch {
      code.textContent = t(
        "تعذّر تعديل رابط المتابعة. حدّث اللوحة.|Could not change link. Refresh the dashboard.",
      );
    } finally {
      sharing = false;
      update();
    }
  }
  create.onclick = () => link(false);
  revoke.onclick = () => link(true);
  find(".watchRefresh").onclick = update;
  const refreshVisible = () => {
    if (!host.isConnected || host.closest("dialog")?.open === false) {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      return;
    }
    if (!document.hidden) update();
  };
  const timer = setInterval(refreshVisible, 15000);
  document.addEventListener("visibilitychange", refreshVisible);
  window.addEventListener("online", refreshVisible);
  update();
}
