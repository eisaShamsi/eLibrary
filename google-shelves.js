import { publicId } from "./account-auth.js";
// Independent consent. Never save a Books token in the Drive session or catalog.
export async function googleShelves(signal) {
  if (!window.google?.accounts?.oauth2)
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  signal.throwIfAborted();
  const result = await new Promise((resolve, reject) => {
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: publicId("google"),
        scope: "https://www.googleapis.com/auth/books",
        include_granted_scopes: false,
        callback: (r) => (r.access_token ? resolve(r) : reject(Error("auth"))),
        error_callback: reject,
      })
      .requestAccessToken({ prompt: "select_account" });
  });
  async function get(path) {
    const response = await fetch(
      "https://www.googleapis.com/books/v1/mylibrary/bookshelves" + path,
      {
        headers: { Authorization: "Bearer " + result.access_token },
        credentials: "omit",
        redirect: "error",
        signal,
      },
    );
    if (!response.ok) throw Error("books");
    return response.json();
  }
  const { items = [] } = await get("");
  return items
    .filter((s) => Number.isSafeInteger(s.id))
    .map((s) => ({
      name: s.title + " (" + (s.volumeCount ?? "—") + ")",
      async read() {
        const books = [];
        for (let i = 0; ;) {
          const page = await get(
            "/" + s.id + "/volumes?maxResults=40&startIndex=" + i,
          );
          if (!page.items?.length) break;
          for (const row of page.items) {
            const v = row.volumeInfo || {};
            if (!v.title || !row.id) continue;
            books.push({
              title: v.title,
              author: v.authors?.join(", "),
              id: row.id,
              language: v.language,
              publisher: v.publisher,
              year: v.publishedDate?.slice(0, 4),
              isbn: v.industryIdentifiers?.find((o) => o.type === "ISBN_13")
                ?.identifier,
              cover: v.imageLinks?.thumbnail?.replace(/^http:/, "https:"),
            });
          }
          i += page.items.length;
          if (i >= (page.totalItems ?? s.volumeCount) || page.items.length < 40)
            break;
        }
        return books;
      },
    }));
}
