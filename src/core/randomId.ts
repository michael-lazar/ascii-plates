/**
 * Ids that are unique across windows and tabs.
 *
 * `crypto.randomUUID` would do, but a browser offers it only in a secure
 * context, and the web build may be served over plain http on a local
 * network, where it is missing. `crypto.getRandomValues` is there in every
 * context, and an id only has to be unlikely to collide, not secret, so
 * the id is built from it: a version 4 UUID in shape, so it reads like
 * the ids that came before.
 */
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // The version (4) and variant (10xx) bits, as RFC 9562 sets them.
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
