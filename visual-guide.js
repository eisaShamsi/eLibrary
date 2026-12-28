import { verifySpines } from "./spine-verify.js";
// Horizontal positions are measured from the physical left in thousandths.
export function gaps(spans, width, mm) {
  if (!(mm > 0 && width > 0) || !spans.length || spans.some((s) => !s))
    return [];
  const out = [];
  let edge = 0;
  for (const [l, r] of [...spans]
    .sort((a, b) => a[0] - b[0])
    .concat([[1000, 1000]])) {
    if (l < edge || r < l || r > 1000) return [];
    if ((l - edge) * width >= mm * 100) out.push([edge, l]);
    edge = r;
  }
  return out;
}
const W = 192,
  H = 40;
function sampler() {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  return (source) => {
    ctx.drawImage(source, 0, 0, W, H);
    return ctx.getImageData(0, 0, W, H).data;
  };
}
// Compare a grid of RGB samples at several scales. Require a unique peak.
export function locate(ref, live, span) {
  const start = Math.round((span[0] * W) / 1000),
    width = Math.round(((span[1] - span[0]) * W) / 1000);
  if (width < 5) return null;
  const scores = [];
  let texture = 0;
  const delta = (a, i, b, j) =>
    Math.abs(a[i] - b[j]) +
    Math.abs(a[i + 1] - b[j + 1]) +
    Math.abs(a[i + 2] - b[j + 2]);
  for (let y = 1; y < H; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = 4 * (y * W + start + x);
      texture += delta(ref, i, ref, i - 4 * W);
    }
  if (texture < 4 * (H - 1) * (width - 2)) return null;
  for (const scale of [0.85, 1, 1.15]) {
    const w = Math.round(width * scale);
    for (let left = 0; left + w <= W; left++) {
      let sum = 0;
      for (let x = 0; x < 8; x++) {
        const rx = start + Math.floor(((x + 0.5) * width) / 8),
          lx = left + Math.floor(((x + 0.5) * w) / 8);
        for (let y = 1; y < H - 1; y++)
          sum += delta(ref, 4 * (y * W + rx), live, 4 * (y * W + lx));
      }
      scores.push({ left, w, error: sum / (8 * 3 * (H - 2)) });
    }
  }
  scores.sort((a, b) => a.error - b.error);
  const best = scores[0];
  if (
    !best ||
    best.error > 26 ||
    scores.some(
      (s) =>
        Math.abs(s.left - best.left) > width * 0.65 && s.error < best.error + 7,
    )
  )
    return null;
  let context = 0,
    count = 0;
  for (let x = 0; x < W; x += 2)
    if (
      Math.abs(x - start - width / 2) > width * 0.6 &&
      Math.abs(x - best.left - best.w / 2) > width * 0.6
    ) {
      for (let y = 0; y < H; y += 3) {
        const i = 4 * (y * W + x);
        context += delta(ref, i, live, i);
        count++;
      }
    }
  return {
    left: best.left / W,
    width: best.w / W,
    moved:
      count > W &&
      context / count < 60 &&
      Math.abs(best.left - start) > width * 0.7,
  };
}
let active;
export function stopGuide() {
  active?.();
}
export function startGuide({ panel, signal, t, img, span, title }) {
  stopGuide();
  const box = document.createElement("section");
  box.className = "liveLocator";
  box.innerHTML =
    '<strong dir="auto"></strong><div dir="ltr"><video muted playsinline></video><i hidden></i></div><small role="status"></small><button type="button"></button>';
  panel.prepend(box);
  const video = box.querySelector("video"),
    mark = box.querySelector("i"),
    status = box.querySelector("small"),
    stop = box.querySelector("button");
  box.querySelector("strong").textContent = title;
  stop.textContent = t("إيقاف الكاميرا|Stop camera");
  const hint = t("حاذِ الرف مع الصورة|Live guide · align shelf with photo");
  status.textContent = hint;
  let stream,
    timer,
    closed = false,
    prior,
    streak = 0;
  const verify = document.createElement("button"),
    snap = document.createElement("canvas");
  verify.className = "verifyTitle";
  verify.type = "button";
  verify.disabled = true;
  const checkLabel = t("تحقّق من العنوان|Verify title") + " · OCR";
  verify.textContent = checkLabel;
  snap.hidden = true;
  video.after(snap);
  box.append(verify);
  const task = new AbortController();
  verify.onclick = async () => {
    if (!snap.hidden) {
      snap.width = 0;
      snap.hidden = true;
      video.hidden = false;
      status.textContent = hint;
      verify.textContent = checkLabel;
      return;
    }
    if (video.readyState < 2) return;
    const scale = Math.min(
      2,
      2000 / Math.max(video.videoWidth, video.videoHeight),
    );
    snap.width = Math.round(scale * video.videoWidth);
    snap.height = Math.round(scale * video.videoHeight);
    snap
      .getContext("2d", { willReadFrequently: true })
      .drawImage(video, 0, 0, snap.width, snap.height);
    streak = 0;
    prior = null;
    mark.hidden = true;
    video.hidden = true;
    snap.hidden = false;
    verify.disabled = true;
    const reading = t("قراءة محلية…|Reading locally…");
    status.textContent = reading;
    try {
      const result = await verifySpines({
        snap,
        img,
        span,
        title,
        ...panel.closest("#shelfImport").spineReader(),
        signal: task.signal,
        progress: (i, n) => (status.textContent = reading + " " + i + "/" + n),
      });
      if (closed) return;
      status.textContent = result
        ? result.line.title +
          " · " +
          t("درجة المطابقة|Match score") +
          " " +
          Math.round(result.score * 100) +
          "/100 · " +
          t("مراجعة|Review")
        : t("لا توجد مطابقة فريدة|No unique match");
    } catch {
      status.textContent = t("لم تُقرأ عناوين واضحة|No readable titles");
    } finally {
      verify.disabled = false;
      verify.textContent = t("استئناف|Resume");
    }
  };
  function close() {
    task.abort();
    snap.width = 0;
    closed = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    box.remove();
    observer.disconnect();
    document.removeEventListener("visibilitychange", hide);
    window.removeEventListener("pagehide", close);
    signal.removeEventListener("abort", close);
    if (active === close) active = null;
  }
  const hide = () => {
    if (document.hidden) close();
  };
  const observer = new MutationObserver(() => {
    if (
      !box.isConnected ||
      box.closest("[hidden]") ||
      box.closest("dialog:not([open])")
    )
      close();
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["hidden", "open"],
  });
  active = stop.onclick = close;
  signal.addEventListener("abort", close, { once: true });
  document.addEventListener("visibilitychange", hide);
  window.addEventListener("pagehide", close);
  box.scrollIntoView({ block: "center" });
  const sample = sampler();
  function fail() {
    if (closed) return;
    close();
    panel.querySelector(".photoStatus").textContent = t(
      "الكاميرا غير متاحة · أعد المحاولة|Camera unavailable · Retry",
    );
  }
  async function run() {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    if (closed) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    stream.getVideoTracks()[0].addEventListener("ended", close, { once: true });
    video.srcObject = stream;
    await Promise.all([img.decode(), video.play()]);
    if (closed) return;
    verify.disabled = false;
    const ref = sample(img);
    function frame() {
      if (closed) return;
      try {
        if (!snap.hidden) {
          timer = setTimeout(frame, 200);
          return;
        }
        const match =
          video.readyState >= 2 ? locate(ref, sample(video), span) : null;
        streak =
          match &&
          prior &&
          Math.abs(match.left - prior.left) < match.width * 0.3
            ? streak + 1
            : 1;
        prior = match;
        mark.hidden = !match || streak < 3;
        let msg = hint;
        if (!mark.hidden) {
          mark.style.left = match.left * 100 + "%";
          mark.style.width = match.width * 100 + "%";
          msg = match.moved
            ? t("انتقال محتمل|Possible move")
            : t("مراجعة|Review");
        }
        if (status.textContent !== msg) status.textContent = msg;
        timer = setTimeout(frame, 160);
      } catch {
        fail();
      }
    }
    frame();
  }
  run().catch(fail);
}
