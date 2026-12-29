// Runs in the isolated world of the tab selected by the user. Only read citation metadata.
function capture() {
  if (!["http:", "https:"].includes(location.protocol)) return;
  const all = (k) =>
    Array.from(
      document.head.querySelectorAll(
        'meta[name="' + k + '" i],meta[property="' + k + '" i]',
      ),
    )
      .slice(0, 100)
      .map((m) => m.content.trim().slice(0, 1000))
      .filter(Boolean);
  const get = (...ks) => ks.map((k) => all(k)[0]).find(Boolean);
  const title =
    get("citation_title", "dc.title", "og:title") ||
    document.title.trim().slice(0, 1000);
  if (!title) return;
  const journal = get("citation_journal_title");
  const authors = all("citation_author");
  if (!authors.length) authors.push(...all("author"), ...all("dc.creator"));
  const year = get(
    "citation_date",
    "citation_publication_date",
    "dc.date",
    "article:published_time",
  )?.match(/\d{4}/)?.[0];
  const doi = get("citation_doi", "prism.doi");
  return {
    id: "riwaq1",
    type: journal ? "article-journal" : "webpage",
    title,
    author: authors.map((literal) => ({ literal })),
    DOI: doi,
    "container-title": journal || get("og:site_name"),
    volume: get("citation_volume"),
    issue: get("citation_issue"),
    page: [get("citation_firstpage"), get("citation_lastpage")]
      .filter(Boolean)
      .join("–"),
    issued: year ? { "date-parts": [[Number(year)]] } : undefined,
    URL: location.origin + location.pathname,
  };
}
async function popup() {
  const ui = await (await fetch("labels.json")).json();
  const lang = chrome.i18n.getUILanguage().toLowerCase().replace("_", "-");
  const [save, fail, dir] = ui[lang] || ui[lang.split("-")[0]] || ui.en;
  document.documentElement.dir = dir;
  const preview = document.querySelector("#preview"),
    send = document.querySelector("#send"),
    file = document.querySelector("#file"),
    status = document.querySelector("#status");
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const [{ result: r }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: capture,
    });
    if (!r) throw Error();
    preview.textContent = [
      r.title,
      ...r.author.map((a) => a.literal),
      r["container-title"],
      r.issued?.["date-parts"][0][0],
      r.DOI,
      r.URL,
    ]
      .filter(Boolean)
      .join(" · ");
    send.textContent = save + " · riwaqelibrary.ae";
    send.hidden = file.hidden = false;
    const data = JSON.stringify([r], null, 2);
    file.onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([data], { type: "application/json" }),
      );
      a.download = "RIWAQ.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    };
    send.onclick = async () => {
      send.disabled = true;
      try {
        if (
          !(await chrome.permissions.request({
            origins: ["https://riwaqelibrary.ae/*"],
          }))
        )
          throw Error();
        status.textContent = "…";
        if (!(await chrome.runtime.sendMessage({ data }))) throw Error();
        window.close();
      } catch {
        status.textContent = fail + " · CSL JSON ↓";
        send.disabled = false;
      }
    };
  } catch {
    preview.textContent = fail;
  }
}
popup();
