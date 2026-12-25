import { position, mark, lastPage } from "./reading-cloud.js";

// Audio uses the same scoped checkpoint as reading, in seconds plus one.
// The hash identifies the exact bytes, so a print edition has no shared cursor.
export function listen(file, b, t, client) {
  const d = b.digital,
    player = document.createElement("dialog");
  player.className = "listening";
  player.innerHTML = `<button type="button">${t("إغلاق|Close")}</button><h3 dir="auto"></h3><audio controls preload="metadata"></audio><small role="status"></small>`;
  const audio = player.querySelector("audio"),
    notice = player.querySelector("small");
  player.querySelector("h3").textContent = b.title;
  player.querySelector("button").onclick = () => player.close();
  const url = URL.createObjectURL(
    file.slice(
      0,
      file.size,
      {
        MP3: "audio/mpeg",
        M4B: "audio/mp4",
        M4A: "audio/mp4",
        WAV: "audio/wav",
        OGG: "audio/ogg",
      }[d.format],
    ),
  );
  let ready = false,
    last = -1,
    flushed = -1;
  function remember() {
    if (!ready || !Number.isFinite(audio.currentTime)) return;
    const second = audio.ended ? 0 : Math.floor(audio.currentTime);
    if (second === last) return;
    last = second;
    mark(client, d, second + 1);
    if (Math.abs(last - flushed) >= 15) flush();
  }
  function flush() {
    if (!ready || flushed === last) return;
    flushed = last;
    notice.textContent = t("حُفظ موضع الاستماع|Listening position saved");
    if (client)
      position(client, d)
        .then((value) => {
          if (value?.page === last + 1)
            notice.textContent = t("تمت مزامنة الموضع|Position synced");
        })
        .catch(() => (notice.textContent = t("حُفظ محليًا|Saved locally")));
  }
  audio.onerror = () => {
    notice.textContent = t(
      "تعذّر تشغيل الملف. تحقق من الصيغة ودعم المتصفح.|Cannot play this file. Check format and browser support.",
    );
  };
  const initial = position(client, d).catch(() => null);
  audio.onloadedmetadata = async () => {
    await Promise.race([
      initial,
      new Promise((resolve) => setTimeout(resolve, 4000)),
    ]);
    if (!player.open) return;
    const start = lastPage(client, d) - 1;
    last = flushed = start < audio.duration ? start : 0;
    if (!audio.currentTime) audio.currentTime = last;
    ready = true;
  };
  audio.ontimeupdate = remember;
  audio.onpause =
    audio.onseeked =
    audio.onended =
      () => {
        remember();
        flush();
      };
  const hide = () => {
    if (document.hidden) {
      remember();
      flush();
    }
  };
  document.addEventListener("visibilitychange", hide);
  player.onclose = () => {
    remember();
    flush();
    ready = false;
    document.removeEventListener("visibilitychange", hide);
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
    player.remove();
  };
  document.body.append(player);
  player.showModal();
  audio.src = url;
}
