/** Byte helpers that work with Node Buffers and plain Uint8Arrays (browser). */
export function toBase64(data: Uint8Array): string {
  const B = (globalThis as { Buffer?: { from(d: Uint8Array): { toString(enc: string): string } } }).Buffer;
  if (B) return B.from(data).toString("base64");
  let bin = "";
  for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const toUtf8 = (data: Uint8Array): string => new TextDecoder().decode(data);
