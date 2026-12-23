// Optional Cloudflare Worker for an operator-owned deployment. Never log headers or bodies.
const origin = "https://eisashamsi.github.io";
const routes = new Map([
  ["/register", "https://accounts.evernote.com/auth/register"],
  ["/token", "https://accounts.evernote.com/auth/token"],
  ["/mcp", "https://mcp.evernote.com/mcp"],
]);
export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (!routes.has(path) || request.headers.get("Origin") !== origin)
      return new Response(null, { status: 403 });
    const permitted = [
      "Authorization",
      "Content-Type",
      "Accept",
      "Mcp-Session-Id",
      "MCP-Protocol-Version",
    ];
    const responseHeaders = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": permitted.join(", "),
      "Access-Control-Expose-Headers": "Mcp-Session-Id",
      "Cache-Control": "no-store",
      Vary: "Origin",
    };
    if (request.method === "OPTIONS")
      return new Response(null, { headers: responseHeaders, status: 204 });
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const headers = new Headers();
    for (const key of permitted)
      if (request.headers.has(key)) headers.set(key, request.headers.get(key));
    const response = await fetch(routes.get(path), {
      headers,
      method: "POST",
      body: request.body,
      redirect: "error",
    });
    for (const key of ["Content-Type", "Mcp-Session-Id"])
      if (response.headers.has(key))
        responseHeaders[key] = response.headers.get(key);
    return new Response(response.body, {
      headers: responseHeaders,
      status: response.status,
    });
  },
};
