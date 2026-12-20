import { chunks } from "./base64";
export const suspicious = (s: string) =>
  /-----BEGIN (?:[A-Z0-9 ]{1,48} )?PRIVATE KEY-----|github_pat_|gh[pousr]_|glpat-|AKIA[0-9A-Z]{16}|sk_live_/.test(
    s,
  );
export function scan(s: string) {
  let overlap = "";
  for (const block of chunks(s)) {
    if (suspicious(overlap + block)) return true;
    overlap = block.slice(-128);
  }
  return false;
}
