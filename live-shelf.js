import { states, clearReading, mergeReadings } from "./shelf-inventory.js";
import { isbnOf } from "./shelf-catalog.js";
import { shelfLayout, cropSpine } from "./spine-detection.js";
import { startOCR } from "./ocr-languages.js";
import { catalogKey } from "./script-search.js";

// A small colour grid in spine coordinates follows a moving book without
// retaining a video history. Two adjacent copies can never share one track.
function signature(frame, box) {
  const values = [];
  for (let j = 0; j < 16; j++) {
    const v = (j + 0.5) / 16;
    const [left, right] = box.top.map((x, i) => x + (box.bottom[i] - x) * v);
    for (let k = 0; k < 4; k++) {
      const sum = [0, 0, 0];
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const x = Math.floor(
            left + (right - left) * (0.1 + 0.2 * (k + (a + 0.5) / 3)),
          );
          const y = Math.floor(frame.height * (v + (b - 1) / 54));
          const at = 4 * (y * frame.width + x);
          for (let c = 0; c < 3; c++) sum[c] += frame.data[at + c];
        }
      values.push(...sum.map((n) => Math.round(n / 9)));
    }
  }
  return values;
}
function distance(a, b) {
  let sum = 0;
  const exposure = Math.max(
    -18,
    Math.min(18, a.reduce((v, x, i) => v + x - b[i], 0) / a.length),
  );
  for (let i = 0; i < a.length; i++)
    sum += Math.abs(a[i] - b[i] - exposure) + Math.abs(exposure) * 0.35;
  return sum / a.length;
}
export function followSpines(previous, frame, boxes) {
  const unused = new Set(previous);
  return boxes.map((box) => {
    const print = signature(frame, box),
      x = (box.top[0] + box.top[1]) / 2 / frame.width;
    const width = box.width / frame.width;
    let best,
      cost = 25;
    for (const candidate of unused) {
      const dx = Math.abs(candidate.x - x);
      if (
        dx > Math.max(0.15, width * 1.25) ||
        Math.abs(candidate.width - width) > width * 0.32
      )
        continue;
      const score = distance(print, candidate.print) + dx * 40;
      if (score < cost) {
        best = candidate;
        cost = score;
      }
    }
    unused.delete(best);
    const still =
      best && Math.abs(best.x - x) < Math.min(0.014, width * 0.15) && cost < 14;
    return {
      box,
      print,
      x,
      width,
      stable: still ? best.stable + 1 : 1,
      id: best?.id || {},
    };
  });
}

// A matching title alone cannot distinguish different editions or bindings.
export function sameSpine(previous, print, lines) {
  const key = catalogKey(lines[0]?.title);
  if (!key || key !== catalogKey(previous.lines[0]?.title)) return false;
  const ids = (rows) => rows.map((l) => isbnOf(l.title)).filter(Boolean);
  const a = ids(previous.lines),
    b = ids(lines);
  if (a.length && b.length && !a.some((id) => b.includes(id))) return false;
  return distance(previous.print, print) < 12;
}

export function liveShelf({
  capture,
  root,
  t,
  languages,
  signal,
  read,
  commit,
  lock,
  existing,
}) {
  const get = (id) => root.querySelector("#" + id);
  const toggle = get("shelfLive"),
    panel = get("liveReader"),
    video = get("shelfVideo"),
    overlay = get("liveBoxes"),
    status = get("liveStatus"),
    latest = get("liveTitle");
  const boundary = get("roundLive");
  const startLabel = toggle.textContent;
  let session;
  const tracksOff = (stream) =>
    stream?.getTracks().forEach((track) => track.stop());
  function stop(message = "") {
    const run = session;
    if (!run) return;
    session = null;
    run.abort.abort();
    clearTimeout(run.timer);
    tracksOff(run.stream);
    video.srcObject = null;
    boundary.hidden = true;
    panel.hidden = true;
    overlay.width = 0;
    run.worker?.terminate();
    run.frame.width = 0;
    get("roundCounts").textContent = "";
    latest.textContent = "";
    toggle.textContent = startLabel;
    toggle.setAttribute("aria-pressed", "false");
    run.flush?.();
    if (!signal.aborted) {
      run.round?.stop();
      for (const { rows, thumb } of run.groups) {
        commit(rows, thumb);
        thumb.width = 0;
      }
      lock(false);
      status.textContent = message || t("مراجعة|Review") + " · " + run.count;
    }
  }
  signal.addEventListener("abort", () => stop(), { once: true });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) stop();
    },
    { signal },
  );
  window.addEventListener("pagehide", () => stop(), { signal });
  function draw(run) {
    const ctx = overlay.getContext("2d");
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    ctx.save();
    if (run.stacked) ctx.setTransform(0, -1, 1, 0, 0, overlay.height);
    ctx.lineWidth = 4;
    ctx.font = "bold 21px sans-serif";
    ctx.textAlign = "center";
    for (const {
      box: { top, bottom },
      id,
      x,
    } of run.tracks) {
      ctx.strokeStyle = id.color || "#ffd06b";
      ctx.beginPath();
      ctx.moveTo(top[0], 3);
      ctx.lineTo(top[1], 3);
      ctx.lineTo(bottom[1], run.height - 3);
      ctx.lineTo(bottom[0], run.height - 3);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(x * run.width, 25, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#092824";
      ctx.fillText(id.symbol || "…", x * run.width, 32);
    }
    ctx.restore();
  }
  async function process(run, targets) {
    run.reading = true;
    boundary.disabled = true;
    const snap = document.createElement("canvas");
    const scale = Math.min(
      1,
      2200 / Math.max(video.videoWidth, video.videoHeight),
    );
    snap.width = Math.round(video.videoWidth * scale);
    snap.height = Math.round(video.videoHeight * scale);
    if (run.stacked) {
      const w = snap.width;
      snap.width = snap.height;
      snap.height = w;
      const ctx = snap.getContext("2d");
      ctx.setTransform(0, 1, -1, 0, snap.width, 0);
      ctx.drawImage(video, 0, 0, w, snap.width);
    } else
      snap.getContext("2d").drawImage(video, 0, 0, snap.width, snap.height);
    const ratio = snap.width / run.width;
    const rows = [];
    const earlier = new Set(run.books);
    for (const track of run.tracks) earlier.delete(track.id.book);
    run.flush = () => {
      if (run.round) {
        run.round.save(run.books);
      } else if (rows.length) {
        const thumb = document.createElement("canvas");
        thumb.width = Math.min(900, snap.width);
        const factor = thumb.width / snap.width;
        thumb.height = Math.max(1, Math.round(snap.height * factor));
        thumb.getContext("2d").drawImage(snap, 0, 0, thumb.width, thumb.height);
        for (const row of rows)
          for (const edge of ["top", "bottom"])
            row.box[edge] = row.box[edge].map((v) => v * factor);
        run.groups.push({ rows, thumb });
      }
      snap.width = 0;
      run.flush = null;
    };
    try {
      for (const { box, id, print } of targets) {
        if (session !== run) return;
        const resize = (n) => Math.round(n * ratio);
        const region = {
          width: resize(box.width),
          top: box.top.map(resize),
          bottom: box.bottom.map(resize),
        };
        const crop = cropSpine(snap, region);
        const lines = await read(crop, run.worker, run.abort.signal);
        crop.width = 0;
        if (session !== run) return;
        const title = lines[0]?.title || "",
          key = catalogKey(title);
        id.done = true;
        const prior = [...earlier].find((book) =>
          sameSpine(book, print, lines),
        );
        if (prior) {
          earlier.delete(prior);
          prior.lines = mergeReadings(prior.lines, lines);
          prior.reads++;
          id.book = prior;
        } else {
          id.book = { box: region, lines, print, reads: 1 };
          rows.push(id.book);
          run.books.push(id.book);
          run.count++;
        }
        const state = prior
          ? prior.state
          : !clearReading(id.book.lines)
            ? "review"
            : existing.has(key)
              ? "owned"
              : run.names.has(key)
                ? "repeat"
                : "new";
        id.book.state = state;
        [id.symbol, id.color] = states[state];
        if (key) run.names.add(key);
        if (run.round) {
          const totals = { new: 0, owned: 0, review: 0, repeat: 0 };
          for (const item of run.books) totals[item.state]++;
          get("roundCounts").textContent = Object.entries(totals)
            .map(([state, n]) => states[state][0] + " " + n)
            .join("  ·  ");
        }
        const best = id.book.lines[0];
        latest.textContent =
          id.symbol +
          " " +
          (best?.title || t("مراجعة|Review")) +
          (best ? " · OCR " + Math.round(best.confidence) + "/100" : "");
      }
      run.flush();
      run.reading = false;
      if (run.round) boundary.disabled = false;
    } catch {
      if (session === run) stop(t("لم تُقرأ عناوين واضحة|No readable titles"));
    }
  }
  function tick(run) {
    if (run !== session) return;
    if (!root.isConnected || !root.closest("dialog[open]") || document.hidden) {
      stop();
      return;
    }
    if (run.hold) {
      run.timer = setTimeout(() => tick(run), 240);
      return;
    }
    try {
      if (video.readyState >= 2 && video.videoWidth) {
        if (
          run.videoWidth !== video.videoWidth ||
          run.videoHeight !== video.videoHeight
        ) {
          run.videoWidth = video.videoWidth;
          run.videoHeight = video.videoHeight;
          const scale = Math.min(
            1,
            640 / Math.max(video.videoWidth, video.videoHeight),
          );
          overlay.width = run.frame.width = Math.round(
            video.videoWidth * scale,
          );
          overlay.height = run.frame.height = Math.round(
            video.videoHeight * scale,
          );
          run.tracks = [];
        }
        const w = run.frame.width,
          h = run.frame.height;
        run.ctx.drawImage(video, 0, 0, w, h);
        const { frame, boxes, stacked } = shelfLayout(run.frame, run.rotated);
        if (stacked !== run.stacked) run.tracks = [];
        run.stacked = stacked;
        run.width = frame.width;
        run.height = frame.height;
        run.tracks = followSpines(run.tracks, frame, boxes);
        draw(run);
        const targets = run.tracks.filter(
          (track) => track.stable >= 3 && !track.id.done,
        );
        if (run.ready && !run.reading && targets.length)
          void process(run, targets);
        const label =
          (!run.ready || run.reading
            ? t("قراءة محلية…|Reading locally…")
            : run.tracks.length
              ? startLabel
              : t("لم تُقرأ عناوين واضحة|No readable titles")) +
          " · " +
          t("مراجعة|Review") +
          " " +
          run.count;
        if (status.textContent !== label) status.textContent = label;
      }
      run.timer = setTimeout(() => tick(run), 240);
    } catch {
      stop(t("الكاميرا غير متاحة · إعادة المحاولة|Camera unavailable · Retry"));
    }
  }
  boundary.onclick = () => {
    const run = session;
    if (!run?.round || run.reading) return;
    if (run.hold) {
      run.hold = false;
      run.round.refresh();
      return;
    }
    if (!run.round.next()) return;
    run.hold = true;
    run.books = [];
    run.count = 0;
    run.names.clear();
    run.tracks = [];
    draw(run);
    get("roundCounts").textContent = "";
    latest.textContent = status.textContent = "";
    boundary.textContent = t("استئناف|Resume") + " · " + boundary.textContent;
  };
  toggle.onclick = async () => {
    if (session) {
      stop();
      return;
    }
    const run = (session = {
      round: capture?.(),
      abort: new AbortController(),
      frame: document.createElement("canvas"),
      tracks: [],
      groups: [],
      books: [],
      rotated: document.createElement("canvas"),
      names: new Set(),
      count: 0,
    });
    if (run.round) run.names = new Set(run.round.names);
    lock(true);
    boundary.hidden = !run.round;
    boundary.disabled = !run.round;
    toggle.disabled = false;
    toggle.textContent = t("إيقاف الكاميرا|Stop camera");
    toggle.setAttribute("aria-pressed", "true");
    status.textContent = t("مسح بالكاميرا|Scan with camera") + "…";
    let acquired = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      if (session !== run) {
        tracksOff(stream);
        return;
      }
      if (!root.closest("dialog[open]") || document.hidden) {
        tracksOff(stream);
        stop();
        return;
      }
      acquired = true;
      run.stream = stream;
      for (const track of stream.getVideoTracks())
        track.addEventListener(
          "ended",
          () => {
            if (session === run) stop();
          },
          { signal: run.abort.signal },
        );
      panel.hidden = false;
      video.srcObject = stream;
      await video.play();
      if (session !== run) return;
      run.ctx = run.frame.getContext("2d", { willReadFrequently: true });
      tick(run);
      if (session !== run) return;
      const worker = await startOCR(languages());
      if (session !== run) {
        await worker.terminate();
        return;
      }
      run.worker = worker;
      await worker.setParameters({ tessedit_pageseg_mode: "11" });
      run.ready = true;
    } catch {
      if (session === run)
        stop(
          acquired
            ? t("لم تُقرأ عناوين واضحة|No readable titles")
            : t(
                "الكاميرا غير متاحة · إعادة المحاولة|Camera unavailable · Retry",
              ),
        );
    }
  };
}
