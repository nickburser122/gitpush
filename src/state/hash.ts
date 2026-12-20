import { blobSha } from "../core/sha";
export async function hash(s: string) {
  if (s.length < 200000 || typeof Worker === "undefined") return blobSha(s);
  let w: Worker | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      w = new Worker(new URL("./sha.worker.ts", import.meta.url), {
        type: "module",
      });
      const timer = setTimeout(reject, 4000);
      w.onmessage = (e) => {
        clearTimeout(timer);
        if (e.data) resolve(e.data);
        else reject();
      };
      w.onerror = w.onmessageerror = () => {
        clearTimeout(timer);
        reject();
      };
      w.postMessage(s);
    });
  } catch {
    return blobSha(s);
  } finally {
    w?.terminate();
  }
}
