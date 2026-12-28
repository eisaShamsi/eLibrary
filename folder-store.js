import Dexie from "dexie";

// Device-only capabilities. Never attach a handle or path to a catalog row.
export const folders = new Dexie("riwaq-folders");
folders
  .version(1)
  .stores({ roots: "id,library", entries: "[folder+path],folder,hash" });
export async function folderFile(hash) {
  return folders.entries
    .where("hash")
    .equals(hash)
    .filter((e) => !!e.handle && !e.unavailable)
    .first();
}
export async function forgetFolderFile(hash) {
  await folders.entries
    .where("hash")
    .equals(hash)
    .modify((e) => {
      delete e.handle;
    });
}
export async function unlink(id) {
  await folders.transaction("rw", folders.roots, folders.entries, async () => {
    await folders.entries.where("folder").equals(id).delete();
    await folders.roots.delete(id);
  });
}
