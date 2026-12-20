import type { Account, FileChange } from "../core/types";
import { scan, suspicious } from "../core/secrets";
export type Draft = {
  version: 1;
  tip?: string;
  files: Pick<FileChange, "path" | "after" | "sha" | "linked" | "local">[];
  excluded: string[];
  title: string;
  body: string;
  editor?: { path: string; value: string; mode: string };
};
export const draftKey = (a: Account) =>
  JSON.stringify([a.kind, a.repo, a.branch]);
export function safeDraft(d: Draft) {
  return (
    !suspicious(
      [d.title, d.body, d.editor?.path, d.editor?.value].join("\n"),
    ) && !d.files.some((f) => suspicious(f.path) || (f.after && scan(f.after)))
  );
}
export function drafts(
  key: string,
  value?: Draft | null,
  all = false,
): Promise<Draft | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("gitpush-v1", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("drafts"))
        req.result.createObjectStore("drafts");
    };
    req.onblocked = req.onerror = () =>
      reject(Error("Draft storage unavailable"));
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(
          "drafts",
          value === undefined ? "readonly" : "readwrite",
        ),
        store = tx.objectStore("drafts");
      let found: Draft | undefined;
      if (all) {
        const cursor = store.openKeyCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (row) {
            const [provider, repo] = JSON.parse(key);
            if (
              String(row.key).startsWith(
                JSON.stringify([provider, repo]).slice(0, -1) + ",",
              )
            )
              store.delete(row.key);
            row.continue();
          }
        };
      } else if (value === undefined) {
        const get = store.get(key);
        get.onsuccess = () => {
          if (get.result?.version === 1) found = get.result;
        };
      } else if (value === null) store.delete(key);
      else store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve(found);
      };
      tx.onabort = () => {
        db.close();
        reject(Error("Could not save draft. Check storage quota."));
      };
    };
  });
}
