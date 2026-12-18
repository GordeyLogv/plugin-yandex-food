import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

import { injectable } from "inversify";

import type { ICipherTool } from "../../interfaces";

const ALGORITHM = "aes-256-gcm";
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;
const SECRET_ENV = "ENCRYPTION_SECRET";

export class CipherConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "CipherConfigurationError";
  }
}

@injectable()
export class CipherTool implements ICipherTool {
  public async encrypt(plaintext: string): Promise<Buffer> {
    const secret = this.getSecret();
    const salt = randomBytes(SALT_LENGTH);
    const iv = randomBytes(IV_LENGTH);
    const key = scryptSync(secret, salt, KEY_LENGTH);
    const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return Buffer.concat([salt, iv, cipher.getAuthTag(), encrypted]);
  }

  public async decrypt(encrypted: Buffer): Promise<string> {
    const secret = this.getSecret();
    if (encrypted.length < SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH) {
      throw new Error("Зашифрованные данные повреждены: недостаточная длина.");
    }
    const salt = encrypted.subarray(0, SALT_LENGTH);
    const iv = encrypted.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
    const authTag = encrypted.subarray(SALT_LENGTH + IV_LENGTH, SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH);
    const data = encrypted.subarray(SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH);
    const key = scryptSync(secret, salt, KEY_LENGTH);
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  }

  private getSecret(): string {
    const secret = process.env[SECRET_ENV];
    if (secret === undefined || secret.length === 0) {
      throw new CipherConfigurationError(
        `Переменная окружения ${SECRET_ENV} не задана: скопируйте .example.env в .env и укажите секрет шифрования.`,
      );
    }
    return secret;
  }
}
