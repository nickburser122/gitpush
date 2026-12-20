const denied =
  /^(?:node_modules|id_(?:rsa|dsa|ed25519|ecdsa)|credentials\.json)$|\.(?:pem|key|p12|pfx|jks|keystore)$/i;
const controls = /[\p{Cc}\p{Bidi_Control}\\]/u;
export function allowed(part: string) {
  return (
    !!part &&
    !controls.test(part) &&
    !/^[. ]|[. ]$/.test(part) &&
    !denied.test(part)
  );
}
export function valid(path: string) {
  return path.length < 350 && path.split("/").every(allowed);
}
export function checkPaths(paths: Iterable<string>) {
  const names = new Set<string>(),
    dirs = new Set<string>();
  for (const path of paths) {
    if (!valid(path)) throw Error("Invalid or excluded path: " + path);
    const key = path.normalize("NFC").toLowerCase();
    if (names.has(key)) throw Error("Duplicate path: " + path);
    if (dirs.has(key)) throw Error("Path conflicts with a folder: " + path);
    const parts = key.split("/");
    parts.pop();
    let dir = "";
    for (const p of parts) {
      dir = dir ? dir + "/" + p : p;
      if (names.has(dir)) throw Error("Folder conflicts with a file: " + path);
      dirs.add(dir);
    }
    names.add(key);
  }
}
