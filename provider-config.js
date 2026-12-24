// Only public browser identifiers belong here. Never add client secrets.
export const registrations = {
  google:
    "379970068224-ev7q9h5599p0f8bm9i6h6imjlrotrssl.apps.googleusercontent.com",
  microsoft: "7b8c011f-38ed-4f4e-a6f5-5c8cd9788bb9",
  dropbox: "",
  apple: "iCloud.com.eisashamsi.eLibrary",
  appleToken: import.meta.env?.VITE_CLOUDKIT_API_TOKEN?.trim() || "",
  appleEnvironment: "production",
  // Optional operator-controlled HTTPS gateway for Evernote where CORS is unavailable.
  evernoteGateway: "",
};
