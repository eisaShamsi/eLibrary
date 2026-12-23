import { registrations } from "./provider-config.js";
export const callbackURL = new URL("./", location.href).href;
const pendingKey = "eLibrary.oauth.pending",
  sessionKey = "eLibrary.oauth.session";
const params = new URLSearchParams(location.search);
const redirect =
  params.has("state") && (params.has("code") || params.has("error"));
if (redirect) history.replaceState(null, "", callbackURL);
const ms = "https://login.microsoftonline.com/common/oauth2/v2.0/";
const ever = "https://accounts.evernote.com/auth/";
export const everEndpoint = (path) =>
  registrations.evernoteGateway
    ? registrations.evernoteGateway.replace(/\/$/, "") + "/" + path
    : path === "mcp"
      ? "https://mcp.evernote.com/mcp"
      : ever + path;
const oauth = {
  microsoft: {
    authorize: ms + "authorize",
    token: ms + "token",
    scope: "User.Read Files.ReadWrite.AppFolder",
  },
  dropbox: {
    authorize: "https://www.dropbox.com/oauth2/authorize",
    token: "https://api.dropboxapi.com/oauth2/token",
    scope:
      "account_info.read files.metadata.read files.content.read files.content.write",
  },
  evernote: {
    authorize: ever + "authorize",
    token: everEndpoint("token"),
    scope: "read create write",
  },
};
export const publicId = (k) =>
  registrations[k] || localStorage.getItem("eLibrary.public." + k) || "";
export function configured(k) {
  return (
    k === "evernote" ||
    !!(publicId(k) && (k !== "apple" || publicId("appleToken")))
  );
}
const b64 = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export async function check(response) {
  if (!response.ok) throw Error(String(response.status));
  return response;
}
const library = (src, name) =>
  new Promise((resolve, reject) => {
    if (window[name]) return resolve(window[name]);
    const script = document.createElement("script");
    script.src = src;
    script.referrerPolicy = "origin";
    script.onload = () => resolve(window[name]);
    script.onerror = () => reject(Error("sdk"));
    document.head.append(script);
  });
export function remember(provider, result) {
  if (!result?.access_token) throw Error("auth");
  const session = {
    provider,
    access: result.access_token,
    expires: Date.now() + (Number(result.expires_in) || 3600) * 1000,
  };

  return session;
}
export const saveSession = (session) =>
  sessionStorage.setItem(sessionKey, JSON.stringify(session));
export const currentSession = () =>
  JSON.parse(sessionStorage.getItem(sessionKey) || "null");
export function forget() {
  sessionStorage.removeItem(sessionKey);
  sessionStorage.removeItem(pendingKey);
}
export async function login(provider) {
  let client_id = publicId(provider);
  if (!configured(provider)) throw Error("config");
  if (provider === "google") {
    const google = await library(
      "https://accounts.google.com/gsi/client",
      "google",
    );
    const result = await new Promise((resolve, reject) => {
      google.accounts.oauth2
        .initTokenClient({
          client_id,
          scope: "https://www.googleapis.com/auth/drive.file",
          include_granted_scopes: false,
          callback: resolve,
          error_callback: () => reject(Error("auth")),
        })
        .requestAccessToken({ prompt: "select_account" });
    });
    return remember(provider, result);
  }
  if (provider === "evernote") {
    const key = "eLibrary.evernoteClient";
    client_id = localStorage.getItem(key);
    if (!client_id) {
      const response = await check(
        await fetch(everEndpoint("register"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_name: "eLibrary",
            redirect_uris: [callbackURL],
            token_endpoint_auth_method: "none",
            grant_types: ["authorization_code"],
            response_types: ["code"],
          }),
        }),
      );
      client_id = (await response.json()).client_id;
      if (!client_id) throw Error("auth");
      localStorage.setItem(key, client_id);
    }
  }
  const cfg = oauth[provider],
    state = random(),
    verifier = random();
  const code_challenge = b64(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  const query = new URLSearchParams({
    client_id,
    redirect_uri: callbackURL,
    state,
    response_type: "code",
    code_challenge,
    code_challenge_method: "S256",
    scope: cfg.scope,
  });
  if (provider === "microsoft") query.set("prompt", "select_account");
  if (provider === "evernote")
    query.set("resource", "https://mcp.evernote.com");
  sessionStorage.setItem(
    pendingKey,
    JSON.stringify({ state, verifier, client_id, provider, time: Date.now() }),
  );
  location.assign(cfg.authorize + "?" + query);
}
export async function finishLogin() {
  if (!redirect) return null;
  const pending = JSON.parse(sessionStorage.getItem(pendingKey) || "null");
  sessionStorage.removeItem(pendingKey);
  if (
    !pending ||
    pending.state !== params.get("state") ||
    Date.now() - pending.time > 600000 ||
    !params.get("code")
  )
    throw Error("auth");
  const { provider, client_id, verifier } = pending;
  const body = new URLSearchParams({
    client_id,
    code_verifier: verifier,
    redirect_uri: callbackURL,
    code: params.get("code"),
    grant_type: "authorization_code",
  });
  if (provider === "evernote") body.set("resource", "https://mcp.evernote.com");
  const response = await check(
    await fetch(oauth[provider].token, {
      method: "POST",
      body,
      redirect: "error",
      referrerPolicy: "no-referrer",
    }),
  );
  return remember(provider, await response.json());
}
let container;
export async function appleLogin() {
  if (!container) {
    const ck = await library(
      "https://cdn.apple-cloudkit.com/ck/2/cloudkit.js",
      "CloudKit",
    );
    ck.configure({
      containers: [
        {
          containerIdentifier: publicId("apple"),
          environment: registrations.appleEnvironment,
          apiTokenAuth: {
            apiToken: publicId("appleToken"),
            persist: false,
            signInButton: { id: "apple-sign-in-button" },
            signOutButton: { id: "apple-sign-out-button" },
          },
        },
      ],
    });
    container = ck.getDefaultContainer();
  }
  const user =
    (await container.setUpAuth()) || (await container.whenUserSignsIn());
  if (!user) throw Error("auth");
  return { container, user };
}
