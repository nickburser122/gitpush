export const MAX = 2800000;
export function encode(s: string) {
  return bytes(new TextEncoder().encode(s));
}
export function bytes(a: Uint8Array) {
  if (a.length > MAX) throw Error("File exceeds 2.8 MB.");
  let s = "";
  for (let i = 0; i < a.length; i += 24576)
    s += btoa(String.fromCharCode(...a.subarray(i, i + 24576)));
  return s;
}
export function size(s: string) {
  return (s.length / 4) * 3 - (s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0);
}
export function* chunks(s: string) {
  if (size(s) > MAX) throw Error("File exceeds 2.8 MB.");
  const step = 4 * Math.floor(1048576 / 3);
  for (let i = 0; i < s.length; i += step) yield atob(s.slice(i, i + step));
}
export function decode(s: string) {
  const out = new Uint8Array(size(s));
  let n = 0;
  for (const chunk of chunks(s))
    for (let i = 0; i < chunk.length; i++) out[n++] = chunk.charCodeAt(i);
  return out;
}
export function text(s: string | null) {
  if (!s) return "";
  if (size(s) > 150000) return null;
  try {
    const a = decode(s);
    return a.includes(0)
      ? null
      : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(a);
  } catch {
    return null;
  }
}
