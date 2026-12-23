import { clean } from "./metadata.js";
const base = new URL("./scan/", document.baseURI).href;
function snapshot(img, max = 1600) {
  const canvas = document.createElement("canvas");
  const w = img.videoWidth || img.width,
    h = img.videoHeight || img.height;
  const scale = Math.min(1, max / Math.max(w, h));
  canvas.width = w * scale;
  canvas.height = h * scale;
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}
async function decode(canvas) {
  const { prepareZXingModule, readBarcodes } =
    await import("zxing-wasm/reader");
  prepareZXingModule({
    overrides: { locateFile: () => base + "zxing_reader.wasm" },
  });
  const results = await readBarcodes(
    canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height),
    {
      formats: ["EAN13", "EAN8", "UPCA", "Code128", "Code39"],
      tryHarder: true,
    },
  );
  return (results.find((r) => /^97[89]/.test(r.text)) || results[0])?.text;
}
function bookNumber(n) {
  if (/^97[89]\d{10}$/.test(n))
    return (
      [...n].reduce((s, x, i) => s + Number(x) * (i % 2 ? 3 : 1), 0) % 10 === 0
    );
  return (
    /^\d{9}[\dX]$/.test(n) &&
    [...n].reduce((s, x, i) => s + (x === "X" ? 10 : Number(x)) * (10 - i), 0) %
      11 ===
      0
  );
}
export function attachScanner({ form, t, setPhoto, search, barcode }) {
  const box = form.querySelector("#scanner");
  box.innerHTML = `<details><summary>${t("مسح الباركود أو التعرّف على الغلاف|Scan barcode or recognize cover")}</summary>
 ${barcode}<small>${t("ضع المؤشر في حقل الباركود واستخدم قارئ USB أو Bluetooth، ثم اضغط إدخال.|Focus the barcode field and scan with a USB or Bluetooth reader, then press Enter.")}</small>
 <button type="button" id="live">${t("مسح بالكاميرا|Scan with camera")}</button><video muted playsinline hidden style="width:100%"></video>
 <div class="pair"><label>${t("صورة الباركود|Barcode photo")}<input type="file" accept="image/*" id="barcodePhoto"></label>
 <label>${t("قراءة الغلاف بالعربية والإنجليزية|Read Arabic and English cover")}<input type="file" accept="image/*" capture="environment" id="readCover"></label></div>
 <small>${t("تُقرأ الصورة على الجهاز. يحتاج الاستخدام الأول إلى الإنترنت. يُبحث عن رقم ISBN تلقائيًا.|Images are read locally. First use requires internet. ISBN lookup starts automatically.")}</small>
 <p role="status"></p><div id="lines"></div></details>`;
  const $ = (s) => box.querySelector(s),
    f = form.elements,
    video = $("video"),
    live = $("#live"),
    status = $("p"),
    lines = $("#lines");
  let session = 0,
    worker,
    timer;
  function stop() {
    session++;
    clearTimeout(timer);
    video.srcObject?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    video.hidden = true;
    worker?.terminate();
    worker = null;
    live.textContent = t("مسح بالكاميرا|Scan with camera");
  }
  const hide = () => {
    if (document.hidden && video.srcObject) stop();
  };
  document.addEventListener("visibilitychange", hide);
  form.closest("dialog").addEventListener(
    "close",
    () => {
      stop();
      document.removeEventListener("visibilitychange", hide);
    },
    { once: true },
  );
  $("details").ontoggle = () => {
    if (!$("details").open) stop();
  };
  function use(code) {
    stop();
    if (!code) {
      status.textContent = t(
        "لم يُقرأ الرمز. جرّب إضاءة أفضل.|No code detected. Try better lighting.",
      );
      return;
    }
    f.barcode.value = code;
    const n = clean(code);
    if (bookNumber(n)) {
      f.isbn.value = n;
      status.textContent = "ISBN " + n;
      search();
    } else
      status.textContent = t(
        "تم إدخال الباركود. لا يطابق رقم ISBN صالحًا.|Barcode entered. It is not a valid ISBN.",
      );
  }
  for (const input of [f.barcode, f.isbn])
    input.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (input === f.barcode) use(input.value.trim());
        else search();
      }
    };
  f.barcode.oninput = () => {
    clearTimeout(timer);
    if (bookNumber(clean(f.barcode.value)))
      timer = setTimeout(() => use(f.barcode.value), 350);
  };
  const fail = () => {
    stop();
    status.textContent = t(
      "تعذّرت القراءة. تحقّق من الإذن والاتصال أو اختر صورة أو أدخل البيانات يدويًا.|Cannot read. Check permission and connection or try a photo or manual entry.",
    );
  };
  live.onclick = async () => {
    if (video.srcObject) {
      stop();
      return;
    }
    stop();
    const id = session;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      });
      if (id !== session || document.hidden) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.srcObject = stream;
      video.hidden = false;
      live.textContent = t("إيقاف الكاميرا|Stop camera");
      await video.play();
      while (id === session) {
        const code = await decode(snapshot(video));
        if (id === session && code) {
          use(code);
          break;
        }
        await new Promise((r) => setTimeout(r, 300));
      }
    } catch {
      if (id === session) fail();
    }
  };
  for (const input of box.querySelectorAll("input[type=file]"))
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      input.value = "";
      stop();
      const id = session;
      lines.replaceChildren();
      status.textContent = t("جارٍ قراءة الصورة…|Reading image…");
      try {
        const img = await createImageBitmap(file);
        const canvas = snapshot(img);
        img.close();
        if (session !== id) return;
        if (input.id === "barcodePhoto") {
          const code = await decode(canvas);
          if (session === id) use(code);
          return;
        }
        setPhoto(snapshot(canvas, 900).toDataURL("image/jpeg", 0.86));
        const { createWorker } = await import("tesseract.js");
        const reader = await createWorker(["ara", "eng"], 1, {
          workerPath: base + "worker.min.js",
          corePath: base + "tesseract-core-lstm.wasm.js",
          langPath: base,
          workerBlobURL: false,
          errorHandler: () => {
            if (session === id) fail();
          },
        });
        if (session !== id) {
          reader.terminate();
          return;
        }
        worker = reader;
        await reader.setParameters({ tessedit_pageseg_mode: "11" });
        const { data } = await reader.recognize(
          canvas,
          {},
          { text: true, blocks: true },
        );
        if (session !== id) return;
        stop();
        const height = (l) => l.bbox.y1 - l.bbox.y0;
        const texts = data.blocks
          .flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
          .sort((a, b) => height(b) - height(a))
          .map((l) => l.text.trim())
          .filter((x) => x.length > 1);
        if (!texts.length) {
          status.textContent = t(
            "لم يظهر نص واضح. أدخل العنوان يدويًا.|No clear text. Enter title manually.",
          );
          return;
        }
        const fill = (key, text) => {
          f[key].value = text;
          f[key].dispatchEvent(new Event("input", { bubbles: true }));
        };
        if (!f.title.value) fill("title", texts[0]);
        status.textContent = t(
          "راجع العنوان المقترح واختر الأسطر المناسبة، ثم اضغط استكمال البيانات والغلاف.|Review the suggested title and select lines, then click Find details and cover.",
        );
        for (const text of texts.slice(0, 12)) {
          const row = document.createElement("div");
          row.textContent = text;
          for (const [key, label] of [
            ["title", "العنوان|Title"],
            ["author", "المؤلف|Author"],
          ]) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = t(label);
            btn.onclick = () => fill(key, text);
            row.append(btn);
          }
          lines.append(row);
        }
      } catch {
        if (id === session) fail();
      }
    };
}
