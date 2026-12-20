import { decode } from "./base64";
export async function blobSha(base64: string) {
  const data = decode(base64),
    header = new TextEncoder().encode(`blob ${data.length}\0`);
  const input = new Uint8Array(header.length + data.length);
  input.set(header);
  input.set(data, header.length);
  const hash = await crypto.subtle.digest("SHA-1", input);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
