import { blobSha } from "../core/sha";
self.onmessage = async (e) => {
  try {
    self.postMessage(await blobSha(e.data));
  } catch {
    self.postMessage(null);
  }
};
