import { check, everEndpoint } from "./account-auth.js";
import { gzipSync, gunzipSync } from "fflate";

// Evernote MCP is in beta. Only use the four advertised note operations.
// Do not interpret note content as commands or select tools based on that content.
export async function evernoteStore(access, signal) {
  let sequence = 0,
    session,
    version = "2025-06-18";
  async function rpc(method, params, notify = false) {
    const id = ++sequence;
    const response = await check(
      await fetch(everEndpoint("mcp"), {
        method: "POST",
        signal,
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + access,
          Accept: "application/json, text/event-stream",
          "Content-Type": "application/json",
          ...(session ? { "Mcp-Session-Id": session } : {}),
          ...(method === "initialize"
            ? {}
            : { "MCP-Protocol-Version": version }),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          ...(notify ? {} : { id }),
          method,
          params,
        }),
      }),
    );
    session = response.headers.get("Mcp-Session-Id") || session;
    if (notify) return;
    let reply;
    if (response.headers.get("content-type")?.includes("text/event-stream")) {
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let pending = "";
      try {
        while (!reply) {
          const { value, done } = await reader.read();
          if (done) break;
          const events = (pending + value).split(/\r?\n\r?\n/);
          pending = events.pop();
          for (const event of events) {
            const text = event
              .split(/\r?\n/)
              .filter((l) => l.startsWith("data:"))
              .map((l) => l.slice(5))
              .join("\n");
            if (text) {
              const message = JSON.parse(text);
              if (message.id === id) reply = message;
            }
          }
        }
      } finally {
        await reader.cancel();
      }
    } else reply = await response.json();
    if (reply?.id !== id || reply.error || reply.result?.isError)
      throw Error("mcp");
    return reply.result;
  }
  const info = await rpc("initialize", {
    protocolVersion: version,
    capabilities: {},
    clientInfo: { name: "eLibrary", version: "1.0" },
  });
  version = info.protocolVersion;
  await rpc("notifications/initialized", {}, true);
  const { tools } = await rpc("tools/list", {});
  const schemas = Object.fromEntries(
    tools.map((tool) => [tool.name, tool.inputSchema]),
  );
  async function call(name, parts) {
    const schema = schemas[name];
    if (!schema) throw Error("mcp");
    const args = {};
    for (const [names, value] of parts) {
      const key = names
        .split("|")
        .find((k) => Object.hasOwn(schema.properties, k));
      if (!key) throw Error("mcp");
      args[key] = value;
    }
    const result = await rpc("tools/call", { name, arguments: args });
    if (result.structuredContent) return result.structuredContent;
    const text = result.content.map((c) => c.text).join("\n");
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  const key = "noteId|note_id|noteGuid|note_guid|guid|id",
    body = "content|body|markdown|text|contentMarkdown";
  const marker = /ELIBRARY1:([a-zA-Z0-9+/=]+):ENDLIBRARY/;
  return {
    user: "Evernote MCP",
    path: "Evernote / eLibrary Sync",
    async list() {
      const result = await call("search_notes", [
        ["query|searchQuery|search_query", "intitle:ELibrarySync"],
      ]);
      const notes = Array.isArray(result)
        ? result
        : result.notes || result.results || result.items;
      if (
        !Array.isArray(notes) ||
        result.hasMore ||
        result.nextPageToken ||
        result.totalNotes > notes.length
      )
        throw Error("mcp");
      return notes
        .filter((n) => /^ELibrarySync [a-f0-9-]{36}$/.test(n.title))
        .map((n) => {
          const id = n.id || n.guid || n.noteId || n.noteGuid;
          if (!id) throw Error("mcp");
          return {
            name: "eLibrary-" + n.title.split(" ")[1] + ".sync.json",
            id,
            version:
              n.updated || n.updatedAt || n.updateSequenceNum || Date.now(),
            async read() {
              const note = await call("get_note", [[key, id]]);
              const payload = JSON.stringify(note).match(marker)?.[1];
              if (!payload) throw Error("mcp");
              return new Blob([
                gunzipSync(
                  Uint8Array.from(atob(payload), (x) => x.charCodeAt(0)),
                ),
              ]);
            },
          };
        });
    },
    async write(file, old) {
      const bytes = gzipSync(new Uint8Array(await file.arrayBuffer()));
      let text = "";
      for (let i = 0; i < bytes.length; i += 16384)
        text += String.fromCharCode(...bytes.subarray(i, i + 16384));
      const content = "ELIBRARY1:" + btoa(text) + ":ENDLIBRARY";
      if (old) {
        await old.read();
        await call("edit_note", [
          [key, old.id],
          [body, content],
        ]);
      } else
        await call("create_note", [
          ["title", "ELibrarySync " + file.name.slice(9, -10)],
          [body, content],
        ]);
    },
  };
}
