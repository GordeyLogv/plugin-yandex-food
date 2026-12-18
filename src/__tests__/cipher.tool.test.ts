import assert from "node:assert/strict";
import { test } from "node:test";

import { CipherConfigurationError, CipherTool } from "../common/tools/cipher";

function restoreSecret(previous: string | undefined): void {
  if (previous === undefined) {
    delete process.env.ENCRYPTION_SECRET;
  } else {
    process.env.ENCRYPTION_SECRET = previous;
  }
}

test("CipherTool шифрует и расшифровывает разные строки", async (t) => {
  const previous = process.env.ENCRYPTION_SECRET;
  t.after(() => restoreSecret(previous));
  process.env.ENCRYPTION_SECRET = "test-secret";

  const tool = new CipherTool();

  for (const plaintext of ["", "hello", "Привет, мир!"]) {
    const encrypted = await tool.encrypt(plaintext);
    assert.equal(await tool.decrypt(encrypted), plaintext);
  }
});

test("CipherTool использует случайные salt и iv для одинакового текста", async (t) => {
  const previous = process.env.ENCRYPTION_SECRET;
  t.after(() => restoreSecret(previous));
  process.env.ENCRYPTION_SECRET = "test-secret";

  const tool = new CipherTool();
  const first = await tool.encrypt("same text");
  const second = await tool.encrypt("same text");

  assert.notDeepEqual(first, second);
  assert.equal(await tool.decrypt(first), "same text");
  assert.equal(await tool.decrypt(second), "same text");
});

test("CipherTool требует непустой ENCRYPTION_SECRET", async (t) => {
  const previous = process.env.ENCRYPTION_SECRET;
  t.after(() => restoreSecret(previous));

  const tool = new CipherTool();

  delete process.env.ENCRYPTION_SECRET;
  await assert.rejects(
    () => tool.encrypt("text"),
    (error: unknown) =>
      error instanceof CipherConfigurationError &&
      /ENCRYPTION_SECRET/.test(error.message),
  );
  await assert.rejects(
    () => tool.decrypt(Buffer.alloc(44)),
    (error: unknown) => error instanceof CipherConfigurationError,
  );

  process.env.ENCRYPTION_SECRET = "";
  await assert.rejects(
    () => tool.encrypt("text"),
    (error: unknown) =>
      error instanceof CipherConfigurationError &&
      /ENCRYPTION_SECRET/.test(error.message),
  );
});

test("CipherTool отклоняет повреждённый короткий буфер", async (t) => {
  const previous = process.env.ENCRYPTION_SECRET;
  t.after(() => restoreSecret(previous));
  process.env.ENCRYPTION_SECRET = "test-secret";

  const tool = new CipherTool();

  await assert.rejects(
    () => tool.decrypt(Buffer.alloc(43, 1)),
    (error: unknown) =>
      !(error instanceof CipherConfigurationError) &&
      /Зашифрованные данные повреждены: недостаточная длина\./.test(
        (error as Error).message,
      ),
  );
});

test("CipherTool отклоняет изменённый шифротекст и неверный секрет", async (t) => {
  const previous = process.env.ENCRYPTION_SECRET;
  t.after(() => restoreSecret(previous));
  process.env.ENCRYPTION_SECRET = "test-secret";

  const tool = new CipherTool();
  const encrypted = await tool.encrypt("secret text");

  const tampered = Buffer.from(encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  await assert.rejects(() => tool.decrypt(tampered));

  process.env.ENCRYPTION_SECRET = "another-secret";
  await assert.rejects(() => tool.decrypt(encrypted));
});
