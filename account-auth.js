import { clearSlot, pruneKeys, seal, unseal } from "./oauth-storage.js";
import { registrations } from "./provider-config.js";
export const callbackURL = new URL("./", location.href).href;
const pendingKey = "eLibrary.oauth.pending",
  sessionKey = "eLibrary.oauth.session";
const params = new URLSearchParams(location.search);
const redirect =
  params.has("state") && (params.has("code") || params.has("error"));
if (redirect) history.replaceState(null, "", callbackURL);
const ms = "https://login.microsoftonline.com/common/oauth2/v2.0/";
const oauth = {
  microsoft: {
    authorize: ms + "authorize",
    token: ms + "token",
    scope: "User.Read Files.ReadWrite.AppFolder",
  },
};
export const publicId = (k) =>
  registrations[k] || localStorage.getItem("eLibrary.public." + k) || "";
export function configured(k) {
  return !!(publicId(k) && (k !== "apple" || publicId("appleToken")));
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
let activeSession = null;
export async function saveSession(session) {
  await seal(sessionKey, session, session.expires);
  activeSession = session;
}
export const currentSession = () => activeSession;
export async function restoreSession() {
  activeSession = await unseal(sessionKey);
  return activeSession;
}
export function forget() {
  activeSession = null;
  clearSlot(sessionKey);
  clearSlot(pendingKey);
}
export async function login(provider) {
  const client_id = publicId(provider);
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
  const time = Date.now();
  await seal(
    pendingKey,
    { state, verifier, client_id, provider, time },
    time + 600000,
  );
  location.assign(cfg.authorize + "?" + query);
}
export async function finishLogin() {
  pruneKeys();
  if (!redirect) {
    clearSlot(pendingKey);
    return null;
  }
  const pending = await unseal(pendingKey, true);
  if (
    !pending ||
    pending.provider !== "microsoft" ||
    pending.state !== params.get("state") ||
    pending.time > Date.now() ||
    Date.now() - pending.time >= 600000 ||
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
