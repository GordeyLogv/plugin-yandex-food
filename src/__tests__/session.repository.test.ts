import assert from "node:assert/strict";
import { test } from "node:test";

import { SessionRepository } from "../adapters/outbound/repositories";
import { SessionProvider } from "../common/enums";
import { openRepositoryDatabase } from "./repository-db.fixtures.js";

test("SessionRepository.create и get сохраняют сессию, а delete удаляет её", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SessionRepository(database);
    const provider = SessionProvider.YandexFood;
    const state = Buffer.from([0, 1, 2, 255]);

    assert.equal(await repository.get(provider), null);

    await repository.create(provider, state);

    const created = await repository.get(provider);
    assert.ok(created);
    assert.equal(created.provider, provider);
    assert.deepEqual(created.stateEncrypted, state);
    assert.equal(created.status, "active");
    assert.equal(created.lastCheckedAt, created.createdAt);
    assert.equal(created.createdAt, created.updatedAt);
    assert.ok(!Number.isNaN(Date.parse(created.createdAt)));
    assert.ok(!Number.isNaN(Date.parse(created.lastCheckedAt ?? "")));

    await assert.rejects(() => repository.create(provider, Buffer.from("replacement")));
    assert.deepEqual(await repository.get(provider), created);

    await repository.delete(provider);
    assert.equal(await repository.get(provider), null);

    await repository.delete(provider);
  } finally {
    close();
  }
});

test("SessionRepository.update меняет состояние, обновляет updatedAt и возвращает active", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SessionRepository(database);
    const provider = SessionProvider.YandexFood;
    const oldTimestamp = "2000-01-01T00:00:00.000Z";
    const checkedAt = "2001-01-01T00:00:00.000Z";

    await assert.rejects(
      () => repository.update(provider, Buffer.from("missing")),
      {
        message:
          'Сессия для провайдера "yandex_food" не найдена: обновлять нечего.',
      },
    );

    await repository.create(provider, Buffer.from("old"));
    database
      .prepare(
        `UPDATE auth_sessions
         SET created_at = ?, updated_at = ?, last_checked_at = ?, status = ?
         WHERE provider = ?;`,
      )
      .run(oldTimestamp, oldTimestamp, checkedAt, "expired", provider);

    const state = Buffer.from("new");
    await repository.update(provider, state);

    const updated = await repository.get(provider);
    assert.ok(updated);
    assert.deepEqual(updated.stateEncrypted, state);
    assert.equal(updated.createdAt, oldTimestamp);
    assert.equal(updated.status, "active");
    assert.notEqual(updated.lastCheckedAt, checkedAt);
    assert.ok(updated.lastCheckedAt !== null);
    assert.ok(!Number.isNaN(Date.parse(updated.lastCheckedAt)));
    assert.notEqual(updated.updatedAt, oldTimestamp);
    assert.ok(!Number.isNaN(Date.parse(updated.updatedAt)));
  } finally {
    close();
  }
});

test("SessionRepository.markChecked сохраняет статус и время проверки", async (t) => {
  const { database, close } = await openRepositoryDatabase(t);

  try {
    const repository = new SessionRepository(database);
    const provider = SessionProvider.YandexFood;

    await assert.rejects(() => repository.markChecked(provider, "active"), {
      message:
        'Сессия для провайдера "yandex_food" не найдена: отмечать нечего.',
    });

    await repository.create(provider, Buffer.from("state"));

    await repository.markChecked(provider, "active");
    const active = await repository.get(provider);
    assert.ok(active);
    assert.equal(active.status, "active");
    assert.ok(active.lastCheckedAt !== null);
    assert.ok(!Number.isNaN(Date.parse(active.lastCheckedAt)));

    await repository.markChecked(provider, "expired");
    const expired = await repository.get(provider);
    assert.ok(expired);
    assert.equal(expired.status, "expired");
    assert.ok(expired.lastCheckedAt !== null);
  } finally {
    close();
  }
});
