import assert from "node:assert/strict";
import { test } from "node:test";

import { AuthService } from "../adapters/inbound/services/auth";

import type {
  IAuthPipeline,
  ICipherTool,
  ISessionRecord,
  ISessionRepository,
  ISessionValidationPipeline,
  IYandexFoodAuthState,
  SessionStatus,
} from "../common/interfaces";

import { SessionProvider, SessionValidationStatus } from "../common/enums";
import { CipherConfigurationError } from "../common/tools/cipher";

function unexpected(method: string): never {
  throw new Error(`unexpected ${method}`);
}

function authState(origin: string): IYandexFoodAuthState {
  return {
    cookies: [],
    origins: [{ origin, localStorage: [] }],
  };
}

function sessionRecord(stateEncrypted: Buffer): ISessionRecord {
  return {
    provider: SessionProvider.YandexFood,
    stateEncrypted,
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    lastCheckedAt: null,
    status: "active",
  };
}

function createSessionRepository(handlers: {
  get: ISessionRepository["get"];
  create?: ISessionRepository["create"];
  update?: ISessionRepository["update"];
  markChecked?: ISessionRepository["markChecked"];
  delete?: ISessionRepository["delete"];
}): ISessionRepository {
  return {
    get: handlers.get,
    create: handlers.create ?? (async () => unexpected("create")),
    update: handlers.update ?? (async () => unexpected("update")),
    markChecked:
      handlers.markChecked ?? (async () => unexpected("markChecked")),
    delete: handlers.delete ?? (async () => unexpected("delete")),
  };
}

function createCipherTool(handlers: Partial<ICipherTool>): ICipherTool {
  return {
    encrypt: handlers.encrypt ?? (async () => unexpected("encrypt")),
    decrypt: handlers.decrypt ?? (async () => unexpected("decrypt")),
  };
}

function unusedAuthPipeline(): IAuthPipeline {
  return {
    execute: async () => unexpected("authPipeline"),
  };
}

function unusedValidationPipeline(): ISessionValidationPipeline {
  return {
    execute: async () => unexpected("sessionValidationPipeline"),
  };
}

test("AuthService сохраняет новую сессию после входа, если записи нет", async () => {
  const calls: string[] = [];
  const freshState = authState("https://fresh.example");
  const encrypted = Buffer.from("encrypted-fresh");
  let encryptedPlaintext: string | null = null;
  let createdWith: Buffer | null = null;

  const cipherTool = createCipherTool({
    encrypt: async (plaintext) => {
      calls.push("encrypt");
      encryptedPlaintext = plaintext;
      return encrypted;
    },
  });

  const sessionRepository = createSessionRepository({
    get: async (provider) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("get");
      return null;
    },
    create: async (provider, stateEncrypted) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("create");
      createdWith = stateEncrypted;
    },
  });

  const authPipeline: IAuthPipeline = {
    execute: async () => {
      calls.push("auth");
      return freshState;
    },
  };

  const service = new AuthService(
    cipherTool,
    sessionRepository,
    authPipeline,
    unusedValidationPipeline(),
  );

  const result = await service.ensureAuthenticated(
    SessionProvider.YandexFood,
  );

  assert.equal(result, freshState);
  assert.equal(encryptedPlaintext, JSON.stringify(freshState));
  assert.equal(createdWith, encrypted);
  assert.deepEqual(calls, ["get", "auth", "encrypt", "get", "create"]);
});

test("AuthService возвращает активную сохранённую сессию без повторного входа", async () => {
  const calls: string[] = [];
  const savedState = authState("https://saved.example");
  const record = sessionRecord(Buffer.from("encrypted-saved"));
  let checkedStatus: SessionStatus | null = null;
  let validatedCookies: IYandexFoodAuthState["cookies"] | null = null;

  const cipherTool = createCipherTool({
    decrypt: async (encrypted) => {
      calls.push("decrypt");
      assert.equal(encrypted, record.stateEncrypted);
      return JSON.stringify(savedState);
    },
  });

  const sessionRepository = createSessionRepository({
    get: async (provider) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("get");
      return record;
    },
    markChecked: async (provider, status) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("markChecked");
      checkedStatus = status;
    },
  });

  const validationPipeline: ISessionValidationPipeline = {
    execute: async (cookies) => {
      calls.push("validate");
      validatedCookies = cookies;
      return SessionValidationStatus.Active;
    },
  };

  const service = new AuthService(
    cipherTool,
    sessionRepository,
    unusedAuthPipeline(),
    validationPipeline,
  );

  const result = await service.ensureAuthenticated(
    SessionProvider.YandexFood,
  );

  assert.deepEqual(result, savedState);
  assert.equal(validatedCookies, result.cookies);
  assert.equal(checkedStatus, SessionValidationStatus.Active);
  assert.deepEqual(calls, ["get", "decrypt", "validate", "markChecked"]);
});

test("AuthService перепроверяет истёкшую сессию, входит заново и обновляет запись", async () => {
  const calls: string[] = [];
  const savedState = authState("https://saved.example");
  const freshState = authState("https://fresh.example");
  const record = sessionRecord(Buffer.from("encrypted-saved"));
  const encrypted = Buffer.from("encrypted-fresh");
  let encryptedPlaintext: string | null = null;
  let checkedStatus: SessionStatus | null = null;
  let updatedWith: Buffer | null = null;

  const cipherTool = createCipherTool({
    encrypt: async (plaintext) => {
      calls.push("encrypt");
      encryptedPlaintext = plaintext;
      return encrypted;
    },
    decrypt: async (encryptedValue) => {
      calls.push("decrypt");
      assert.equal(encryptedValue, record.stateEncrypted);
      return JSON.stringify(savedState);
    },
  });

  const sessionRepository = createSessionRepository({
    get: async (provider) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("get");
      return record;
    },
    markChecked: async (provider, checked) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("markChecked");
      checkedStatus = checked;
    },
    update: async (provider, stateEncrypted) => {
      assert.equal(provider, SessionProvider.YandexFood);
      calls.push("update");
      updatedWith = stateEncrypted;
    },
  });

  const validationPipeline: ISessionValidationPipeline = {
    execute: async (cookies) => {
      calls.push("validate");
      assert.deepEqual(cookies, savedState.cookies);
      return SessionValidationStatus.Expired;
    },
  };

  const authPipeline: IAuthPipeline = {
    execute: async () => {
      calls.push("auth");
      return freshState;
    },
  };

  const service = new AuthService(
    cipherTool,
    sessionRepository,
    authPipeline,
    validationPipeline,
  );

  const result = await service.ensureAuthenticated(SessionProvider.YandexFood);

  assert.equal(result, freshState);
  assert.equal(checkedStatus, SessionValidationStatus.Expired);
  assert.equal(encryptedPlaintext, JSON.stringify(freshState));
  assert.equal(updatedWith, encrypted);
  assert.deepEqual(calls, [
    "get",
    "decrypt",
    "validate",
    "markChecked",
    "auth",
    "encrypt",
    "get",
    "update",
  ]);
});

test("AuthService при Unknown не меняет БД и не запускает вход", async () => {
  const calls: string[] = [];
  const savedState = authState("https://saved.example");
  const record = sessionRecord(Buffer.from("encrypted-saved"));

  const cipherTool = createCipherTool({
    decrypt: async () => {
      calls.push("decrypt");
      return JSON.stringify(savedState);
    },
  });

  const sessionRepository = createSessionRepository({
    get: async () => {
      calls.push("get");
      return record;
    },
  });

  const validationPipeline: ISessionValidationPipeline = {
    execute: async () => {
      calls.push("validate");
      return SessionValidationStatus.Unknown;
    },
  };

  const service = new AuthService(
    cipherTool,
    sessionRepository,
    unusedAuthPipeline(),
    validationPipeline,
  );

  await assert.rejects(
    () => service.ensureAuthenticated(SessionProvider.YandexFood),
    /Не удалось проверить сессию/,
  );
  assert.deepEqual(calls, ["get", "decrypt", "validate"]);
});

test("AuthService удаляет повреждённую сессию и входит заново", async () => {
  for (const failure of ["decrypt", "json"] as const) {
    const calls: string[] = [];
    const record = sessionRecord(Buffer.from("encrypted-saved"));
    let recordExists = true;
    const freshState = authState("https://fresh.example");
    const encrypted = Buffer.from("encrypted-fresh");

    const cipherTool = createCipherTool({
      decrypt: async () => {
        calls.push("decrypt");
        if (failure === "decrypt") {
          throw new Error("decrypt failed");
        }
        return "{not-json";
      },
      encrypt: async () => {
        calls.push("encrypt");
        return encrypted;
      },
    });

    const sessionRepository = createSessionRepository({
      get: async () => {
        calls.push("get");
        return recordExists ? record : null;
      },
      delete: async () => {
        calls.push("delete");
        recordExists = false;
      },
      create: async (provider, stateEncrypted) => {
        assert.equal(provider, SessionProvider.YandexFood);
        calls.push("create");
        assert.equal(stateEncrypted, encrypted);
      },
    });

    const authPipeline: IAuthPipeline = {
      execute: async () => {
        calls.push("auth");
        return freshState;
      },
    };

    const service = new AuthService(
      cipherTool,
      sessionRepository,
      authPipeline,
      unusedValidationPipeline(),
    );

    const result = await service.ensureAuthenticated(
      SessionProvider.YandexFood,
    );

    assert.equal(result, freshState);
    assert.deepEqual(calls, [
      "get",
      "decrypt",
      "delete",
      "auth",
      "encrypt",
      "get",
      "create",
    ]);
  }
});

test("AuthService пробрасывает ошибку конфигурации шифрования без удаления сессии", async () => {
  const calls: string[] = [];
  const configError = new CipherConfigurationError("ENCRYPTION_SECRET не задан");
  const record = sessionRecord(Buffer.from("encrypted-saved"));

  const cipherTool = createCipherTool({
    decrypt: async () => {
      calls.push("decrypt");
      throw configError;
    },
  });

  const sessionRepository = createSessionRepository({
    get: async () => {
      calls.push("get");
      return record;
    },
  });

  const service = new AuthService(
    cipherTool,
    sessionRepository,
    unusedAuthPipeline(),
    unusedValidationPipeline(),
  );

  await assert.rejects(
    () => service.ensureAuthenticated(SessionProvider.YandexFood),
    (error: unknown) => error === configError,
  );
  assert.deepEqual(calls, ["get", "decrypt"]);
});

test("AuthService пробрасывает ошибки валидации и входа без скрытых записей", async () => {
  const record = sessionRecord(Buffer.from("encrypted-saved"));
  const savedState = authState("https://saved.example");

  const validationError = new Error("validation failed");
  const validationService = new AuthService(
    createCipherTool({
      decrypt: async () => JSON.stringify(savedState),
    }),
    createSessionRepository({
      get: async () => record,
    }),
    unusedAuthPipeline(),
    {
      execute: async () => {
        throw validationError;
      },
    },
  );

  await assert.rejects(
    () => validationService.ensureAuthenticated(SessionProvider.YandexFood),
    (error: unknown) => error === validationError,
  );

  const authError = new Error("auth failed");
  const authService = new AuthService(
    createCipherTool({}),
    createSessionRepository({
      get: async () => null,
    }),
    {
      execute: async () => {
        throw authError;
      },
    },
    unusedValidationPipeline(),
  );

  await assert.rejects(
    () => authService.ensureAuthenticated(SessionProvider.YandexFood),
    (error: unknown) => error === authError,
  );
});

test("AuthService пробрасывает ошибку сохранения после входа", async () => {
  const saveError = new Error("create failed");
  const freshState = authState("https://fresh.example");

  const service = new AuthService(
    createCipherTool({
      encrypt: async () => Buffer.from("encrypted"),
    }),
    createSessionRepository({
      get: async () => null,
      create: async () => {
        throw saveError;
      },
    }),
    {
      execute: async () => freshState,
    },
    unusedValidationPipeline(),
  );

  await assert.rejects(
    () => service.ensureAuthenticated(SessionProvider.YandexFood),
    (error: unknown) => error === saveError,
  );
});
