/** Random UUID v4; Web Crypto works in Node 19+ and every modern browser. */
export const newId = (): string => globalThis.crypto.randomUUID();
