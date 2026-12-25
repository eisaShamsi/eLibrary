import { check } from "./account-auth.js";

const fileName = /^eLibrary-[a-f0-9-]{36}\.sync\.json$/;
const json = async (result) => (await check(await result)).json();
function api(access, signal, origins) {
  return (url, options = {}) => {
    if (!origins.includes(new URL(url).origin)) throw Error("origin");
    return fetch(url, {
      ...options,
      signal,
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { ...options.headers, Authorization: "Bearer " + access },
    });
  };
}
async function download(url, signal) {
  if (!url?.startsWith("https://")) throw Error("download");
  return (
    await check(
      await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal,
      }),
    )
  ).blob();
}
async function google(access, signal) {
  const base = "https://www.googleapis.com",
    drive = base + "/drive/v3/",
    request = api(access, signal, [base]);
  const about = await json(
    request(
      drive +
        "about?fields=user(displayName,emailAddress,permissionId),storageQuota(limit,usage)",
    ),
  );
  async function list(q) {
    const output = [];
    const params = new URLSearchParams({
      q: q + " and trashed = false",
      fields: "nextPageToken,files(id,name,version,size)",
      pageSize: "100",
    });
    for (;;) {
      const page = await json(request(drive + "files?" + params));
      output.push(...page.files);
      if (!page.nextPageToken) return output;
      params.set("pageToken", page.nextPageToken);
    }
  }
  let folder;
  let creatingRoot;
  function root() {
    return (creatingRoot ||= ensureRoot().catch((e) => {
      creatingRoot = null;
      throw e;
    }));
  }
  async function ensureRoot() {
    if (!folder) {
      const mimeType = "application/vnd.google-apps.folder";
      const existing = await list(
        "mimeType = '" +
          mimeType +
          "' and name = 'eLibrary' and 'root' in parents",
      );
      if (existing.length > 1) throw Error("duplicates");
      folder =
        existing[0] ||
        (await json(
          request(drive + "files", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "eLibrary", mimeType }),
          }),
        ));
    }
    return folder.id;
  }
  let sub;
  let creatingBooks;
  function books() {
    return (creatingBooks ||= ensureBooks().catch((e) => {
      creatingBooks = null;
      throw e;
    }));
  }
  async function ensureBooks() {
    if (sub) return sub;
    const parent = await root(),
      mimeType = "application/vnd.google-apps.folder";
    const matches = await list(
      "name = 'Books' and mimeType = '" +
        mimeType +
        "' and '" +
        parent +
        "' in parents",
    );
    if (matches.length > 1) throw Error("duplicates");
    sub =
      matches[0]?.id ||
      (
        await json(
          request(drive + "files", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: "Books",
              mimeType,
              parents: [parent],
            }),
          }),
        )
      ).id;
    return sub;
  }
  return {
    identity: about.user.permissionId || about.user.emailAddress,
    async asset(name) {
      const matches = await list(
        "name = '" + name + "' and '" + (await books()) + "' in parents",
      );
      if (matches.length > 1) throw Error("duplicates");
      if (!matches.length) return;
      const { id, size } = matches[0],
        url = drive + "files/" + encodeURIComponent(id);
      return {
        id,
        size: Number(size),
        read: async () =>
          (await check(await request(url + "?alt=media"))).blob(),
        remove: () =>
          request(url, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ trashed: true }),
          }).then(check),
      };
    },
    async putAsset(file, old) {
      await this.write(file, old, await books());
    },
    user: about.user.emailAddress || about.user.displayName,
    free: about.storageQuota?.limit
      ? about.storageQuota.limit - about.storageQuota.usage
      : null,
    path: "Google Drive / eLibrary",
    async list() {
      return (await list("'" + (await root()) + "' in parents"))
        .filter((f) => fileName.test(f.name))
        .map((f) => ({
          ...f,
          read: async () =>
            (
              await check(
                await request(
                  drive + "files/" + encodeURIComponent(f.id) + "?alt=media",
                ),
              )
            ).blob(),
        }));
    },
    async write(file, old, parent) {
      const url = base + "/upload/drive/v3/files";
      if (file.size > 5 * 1024 * 1024) {
        const start = await check(
          await request(
            url +
              (old ? "/" + encodeURIComponent(old.id) : "") +
              "?uploadType=resumable",
            {
              method: old ? "PATCH" : "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Upload-Content-Type": "application/json",
                "X-Upload-Content-Length": String(file.size),
              },
              body: JSON.stringify(
                old ? {} : { name: file.name, parents: [await root()] },
              ),
            },
          ),
        );
        const dest = start.headers.get("Location");
        if (!dest || !dest.startsWith("https://www.googleapis.com/"))
          throw Error("upload");
        return check(await request(dest, { method: "PUT", body: file }));
      }
      if (old)
        return check(
          await request(
            url + "/" + encodeURIComponent(old.id) + "?uploadType=media",
            { method: "PATCH", body: file },
          ),
        );
      const boundary = "elibrary" + crypto.randomUUID();
      const metadata = { name: file.name, parents: [parent || (await root())] };
      const body = new Blob([
        "--" +
          boundary +
          "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
          JSON.stringify(metadata) +
          "\r\n--" +
          boundary +
          "\r\nContent-Type: " +
          (parent ? "application/octet-stream" : "application/json") +
          "\r\n\r\n",
        file,
        "\r\n--" + boundary + "--\r\n",
      ]);
      return check(
        await request(url + "?uploadType=multipart", {
          method: "POST",
          headers: {
            "Content-Type": "multipart/related; boundary=" + boundary,
          },
          body,
        }),
      );
    },
  };
}
async function microsoft(access, signal) {
  const base = "https://graph.microsoft.com",
    me = base + "/v1.0/me",
    folder = me + "/drive/special/approot";
  const request = api(access, signal, [base]);
  const user = await json(
    request(me + "?$select=displayName,userPrincipalName,id"),
  );
  const quota = await json(request(me + "/drive?$select=quota")).catch(
    () => null,
  );
  return {
    identity: user.id || user.userPrincipalName,
    async asset(name) {
      const response = await request(folder + ":/Books/" + name);
      if (response.status === 404) return;
      const item = await json(response);
      const url = me + "/drive/items/" + encodeURIComponent(item.id);
      return {
        version: item.eTag,
        size: item.size,
        read: () => download(item["@microsoft.graph.downloadUrl"], signal),
        remove: () =>
          request(url, {
            method: "DELETE",
            headers: { "If-Match": item.eTag },
          }).then(check),
      };
    },
    async putAsset(file, old) {
      const put = () =>
        request(folder + ":/Books/" + file.name + ":/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/octet-stream",
            ...(old ? { "If-Match": old.version } : {}),
          },
          body: file,
        });
      let response = await put();
      if (response.status === 404) {
        const created = await request(folder + "/children", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Books", folder: {} }),
        });
        if (created.status !== 409) await check(created);
        response = await put();
      }
      await check(response);
    },
    user: user.userPrincipalName || user.displayName,
    path: "OneDrive / Apps / eLibrary",
    free: quota?.quota?.remaining,
    async list() {
      let url = folder + "/children";
      const rows = [];
      while (url) {
        const page = await json(request(url));
        for (const f of page.value.filter(
          (f) => fileName.test(f.name) && f.file,
        )) {
          rows.push({
            name: f.name,
            version: f.eTag,
            size: f.size,
            read: async () => {
              const url =
                f["@microsoft.graph.downloadUrl"] ||
                (
                  await json(
                    request(
                      me +
                        "/drive/items/" +
                        encodeURIComponent(f.id) +
                        "?$select=id,@microsoft.graph.downloadUrl",
                    ),
                  )
                )["@microsoft.graph.downloadUrl"];
              return download(url, signal);
            },
          });
        }
        url = page["@odata.nextLink"];
      }
      return rows;
    },
    async write(file, old) {
      return check(
        await request(folder + ":/" + file.name + ":/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/octet-stream",
            ...(old ? { "If-Match": old.version } : {}),
          },
          body: file,
        }),
      );
    },
  };
}
export function appleStore({ container, user }, signal) {
  const db = container.privateCloudDatabase,
    recordType = "LibrarySnapshot";
  function records(response) {
    if (response.hasErrors || response.errors?.length) throw Error("cloudkit");
    return response.records;
  }
  return {
    identity: user.userRecordName,
    async asset(name) {
      const result = await db.fetchRecords([name]);
      if (
        result.errors?.[0]?.serverErrorCode === "NOT_FOUND" ||
        result.errors?.[0]?.serverErrorCode === "UNKNOWN_ITEM"
      )
        return;
      const row = records(result)?.[0];
      if (!row) return;
      if (row.recordType !== "DigitalAsset") throw Error("type");
      const asset = row.fields.content.value;
      return {
        version: row.recordChangeTag,
        size: asset.size,
        read: () => download(asset.downloadURL, signal),
        remove: async () => records(await db.deleteRecords([name])),
      };
    },
    async putAsset(file, old) {
      const data = {
        recordType: "DigitalAsset",
        recordName: file.name,
        fields: { content: { value: file } },
      };
      if (old) data.recordChangeTag = old.version;
      if (!records(await db.saveRecords([data])).length)
        throw Error("cloudkit");
    },
    user: user.userRecordName || user.nameComponents?.givenName || "iCloud",
    path: "iCloud / CloudKit / LibrarySnapshot",
    disconnect: () => container.signOut(),
    async list() {
      const rows = [];
      let page = await db.performQuery({ recordType });
      for (;;) {
        for (const r of records(page)) {
          if (!fileName.test(r.recordName)) continue;
          const asset = r.fields.snapshot.value;
          rows.push({
            name: r.recordName,
            version: r.recordChangeTag,
            size: asset.size,
            read: () => download(asset.downloadURL, signal),
          });
        }
        if (!page.moreComing && !page.continuationMarker) return rows;
        page = await db.performQuery(page);
      }
    },
    async write(file, old) {
      const record = {
        recordType,
        recordName: file.name,
        fields: { snapshot: { value: file } },
      };
      if (old) record.recordChangeTag = old.version;
      if (!records(await db.saveRecords([record])).length)
        throw Error("cloudkit");
    },
  };
}
export const stores = { google, microsoft };
