import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import { aesGcmCrypto } from "./cipher";

describe("aesGcmCrypto", () => {
  it("round-trips text", () => {
    const crypto = aesGcmCrypto(randomBytes(32));
    expect(crypto.decrypt(crypto.encrypt("token ✓"))).toBe("token ✓");
  });

  it("refuses another key and tampered data", () => {
    const sealed = aesGcmCrypto(randomBytes(32)).encrypt("secret");
    expect(() => aesGcmCrypto(randomBytes(32)).decrypt(sealed)).toThrow();
    const crypto = aesGcmCrypto(randomBytes(32));
    const data = crypto.encrypt("secret");
    data.writeUInt8(data.readUInt8(data.length - 1) ^ 1, data.length - 1);
    expect(() => crypto.decrypt(data)).toThrow();
  });

  it("needs a 32-byte key", () => {
    expect(() => aesGcmCrypto(randomBytes(16))).toThrow();
  });
});
