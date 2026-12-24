const tag = "elibrary-maintenance";
export const allowed = () => localStorage.backgroundMaintenance !== "off";

export function background(db, hide, resume) {
  let registration,
    last,
    enabled = false,
    hidden = false;
  function schedule() {
    if (enabled) registration?.sync?.register(tag).catch(() => {});
  }
  function periodic() {
    const api = registration?.periodicSync;
    if (!api) return;
    if (enabled)
      api.register(tag, { minInterval: 12 * 3600000 }).catch(() => {});
    else api.unregister(tag).catch(() => {});
  }
  function handoff() {
    if (hidden) return;
    if (!allowed()) {
      hidden = true;
      hide();
      return;
    }
    if (!registration?.active || !enabled) return;
    hidden = true;
    hide();
    registration.active.postMessage({ type: "maintenance-run" });
    schedule();
  }
  function restore() {
    if (!hidden) return;
    hidden = false;
    registration?.active?.postMessage({ type: "maintenance-stop" });
    resume();
  }
  document.addEventListener("visibilitychange", () =>
    document.hidden ? handoff() : restore(),
  );
  window.addEventListener("pagehide", handoff);
  window.addEventListener("pageshow", restore);
  window.addEventListener("offline", schedule);
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        registration = reg;
        periodic();
        if (document.hidden) handoff();
        else if (!navigator.onLine) schedule();
      })
      .catch(console.warn);
  return (job, pending) => {
    enabled = allowed() && pending;
    const config = { id: "maintenance", enabled, ...job };
    const key = JSON.stringify(config);
    if (key !== last) {
      last = key;
      registration?.active?.postMessage({ type: "maintenance-stop" });
      db.cloud
        .put({ ...config, token: crypto.randomUUID() })
        .then(() => {
          if (last !== key) return;
          periodic();
          if (!navigator.onLine) schedule();
          if (document.hidden) handoff();
        })
        .catch(() => {
          last = null;
        });
    }
    return document.hidden && (!allowed() || (enabled && registration?.active));
  };
}
