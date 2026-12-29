import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import type { VaultCrypto } from "./vault";

const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * AES-256-GCM for hosts without Electron's safeStorage (the Picot sidecar).
 * The key lives in the OS keychain and reaches this process on stdin, so it
 * is never on disk next to the vault. Layout: iv | tag | ciphertext.
 */
export function aesGcmCrypto(key: Buffer): VaultCrypto {
  if (key.length !== 32) throw new Error("The vault key must be 32 bytes.");
  return {
    encrypt: (plain) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([
        cipher.update(plain, "utf8"),
        cipher.final()
      ]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]);
    },
    decrypt: (data) => {
      const iv = data.subarray(0, IV_BYTES);
      const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
      const decipher = createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([
        decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
        decipher.final()
      ]).toString("utf8");
    }
  };
}
