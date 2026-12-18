import assert from "node:assert/strict";
import { test } from "node:test";

import { NormalizedRequestHelper } from "../common/helpers/normalized-request";
import {
  CommandEnum,
  OfferSelectionStrategyEnum,
  SearchStateEnum,
} from "../common/enums";

test("NormalizedRequestHelper возвращает top по умолчанию с best-value и без пустого адреса", () => {
  const helper = new NormalizedRequestHelper();

  assert.deepEqual(
    helper.execute([
      "--data",
      "/tmp/data",
      "--query",
      "search",
      "--message",
      " пицца ",
    ]),
    {
      dataDir: { DirPath: "/tmp/data" },
      request: {
        command: CommandEnum.Search,
        state: SearchStateEnum.Top,
        message: " пицца ",
        strategy: OfferSelectionStrategyEnum.BestValue,
      },
    },
  );

  assert.deepEqual(
    helper.execute([
      "--data",
      "/tmp/data",
      "--query",
      "search",
      "--state",
      "top",
      "--message",
      "суши",
      "--strategy",
      "protein-value",
      "--address",
      " Москва ",
    ]),
    {
      dataDir: { DirPath: "/tmp/data" },
      request: {
        command: CommandEnum.Search,
        state: SearchStateEnum.Top,
        message: "суши",
        strategy: OfferSelectionStrategyEnum.ProteinValue,
        address: "Москва",
      },
    },
  );
});

test("NormalizedRequestHelper разбирает feedback и cart, отклоняя недопустимые аргументы", () => {
  const helper = new NormalizedRequestHelper();
  const base = ["--data", "/tmp/data", "--query", "search"];

  assert.deepEqual(
    helper.execute([
      ...base,
      "--state",
      "feedback",
      "--search-id",
      "7",
      "--feedback",
      "2",
    ]),
    {
      dataDir: { DirPath: "/tmp/data" },
      request: {
        command: CommandEnum.Search,
        state: SearchStateEnum.Feedback,
        searchId: 7,
        feedback: 2,
      },
    },
  );

  assert.deepEqual(
    helper.execute([...base, "--state", "cart", "--search-id", "8"]),
    {
      dataDir: { DirPath: "/tmp/data" },
      request: {
        command: CommandEnum.Search,
        state: SearchStateEnum.Cart,
        searchId: 8,
      },
    },
  );

  for (const args of [
    [...base, "--state", "feedback", "--search-id", "7", "--feedback", "2", "--message", "x"],
    [...base, "--state", "feedback", "--search-id", "7", "--feedback", "2", "--strategy", "x"],
    [...base, "--state", "feedback", "--search-id", "7", "--feedback", "2", "--address", "x"],
  ]) {
    assert.throws(
      () => helper.execute(args),
      /The --message, --strategy and --address arguments are not allowed with --state feedback/,
    );
  }

  for (const args of [
    [...base, "--state", "cart", "--search-id", "7", "--message", "x"],
    [...base, "--state", "cart", "--search-id", "7", "--strategy", "x"],
    [...base, "--state", "cart", "--search-id", "7", "--address", "x"],
    [...base, "--state", "cart", "--search-id", "7", "--feedback", "3"],
  ]) {
    assert.throws(
      () => helper.execute(args),
      /The --message, --strategy, --address and --feedback arguments are not allowed with --state cart/,
    );
  }
});

test("NormalizedRequestHelper проверяет searchId и feedback в допустимых пределах", () => {
  const helper = new NormalizedRequestHelper();
  const base = ["--data", "/tmp/data", "--query", "search"];

  for (const badId of [undefined, "0", "-1", "1.5", "abc"]) {
    const args = [
      ...base,
      "--state",
      "feedback",
      "--search-id",
      ...(badId === undefined ? [] : [badId]),
      "--feedback",
      "2",
    ];
    assert.throws(() => helper.execute(args));
  }

  const missingFeedback = [...base, "--state", "feedback", "--search-id", "7"];
  assert.throws(
    () => helper.execute(missingFeedback),
    /The --feedback argument is required with --state feedback/,
  );
  for (const badFeedback of ["0", "6", "1.5", "abc"]) {
    assert.throws(
      () =>
        helper.execute([
          ...base,
          "--state",
          "feedback",
          "--search-id",
          "7",
          "--feedback",
          badFeedback,
        ]),
      /The --feedback argument must be an integer from 1 to 5/,
    );
  }

  assert.throws(
    () => helper.execute([...base, "--state", "cart"]),
    /The --search-id argument is required with --state cart/,
  );
  for (const badId of ["0", "-1", "1.5", "abc"]) {
    assert.throws(
      () =>
        helper.execute([...base, "--state", "cart", `--search-id=${badId}`]),
      /The --search-id argument must be a positive integer/,
    );
  }
});

test("NormalizedRequestHelper обрабатывает profile и запрещает поисковые аргументы", () => {
  const helper = new NormalizedRequestHelper();

  assert.deepEqual(
    helper.execute(["--data", "/tmp/data", "--query", "profile"]),
    {
      dataDir: { DirPath: "/tmp/data" },
      request: { command: CommandEnum.Profile },
    },
  );

  for (const extra of [
    ["--message", "x"],
    ["--strategy", "best-value"],
    ["--address", "x"],
    ["--state", "top"],
    ["--search-id", "1"],
    ["--feedback", "1"],
  ]) {
    assert.throws(
      () => helper.execute(["--data", "/tmp/data", "--query", "profile", ...extra]),
      /The --message, --strategy, --address, --state, --search-id and --feedback arguments are not allowed with --query profile/,
    );
  }
});

test("NormalizedRequestHelper отклоняет отсутствие обязательных аргументов и неизвестные значения", () => {
  const helper = new NormalizedRequestHelper();

  assert.throws(
    () => helper.execute(["--query", "search", "--message", "x"]),
    /The --data argument is required/,
  );
  assert.throws(
    () => helper.execute(["--data", "   ", "--query", "search", "--message", "x"]),
    /The --data argument is required/,
  );
  assert.throws(
    () => helper.execute(["--data", "/tmp/data", "--message", "x"]),
    /The --query argument is required/,
  );
  assert.throws(
    () => helper.execute(["--data", "/tmp/data", "--query", "unknown"]),
    /Unknown command: unknown/,
  );
  assert.throws(
    () => helper.execute(["--data", "/tmp/data", "--query", "search", "--state", "unknown"]),
    /Unknown state: unknown/,
  );
  assert.throws(
    () => helper.execute(["--data", "/tmp/data", "--query", "search", "--state", "top"]),
    /The --message argument is required/,
  );
  assert.throws(
    () =>
      helper.execute([
        "--data",
        "/tmp/data",
        "--query",
        "search",
        "--state",
        "top",
        "--message",
        "x",
        "--strategy",
        "unknown",
      ]),
    /Unknown strategy: unknown/,
  );
  assert.throws(
    () =>
      helper.execute([
        "--data",
        "/tmp/data",
        "--query",
        "search",
        "--state",
        "top",
        "--message",
        "x",
        "--search-id",
        "1",
      ]),
    /The --search-id argument is allowed only with --state feedback or --state cart/,
  );
  assert.throws(
    () =>
      helper.execute([
        "--data",
        "/tmp/data",
        "--query",
        "search",
        "--state",
        "top",
        "--message",
        "x",
        "--feedback",
        "1",
      ]),
    /The --feedback argument is allowed only with --state feedback/,
  );
  assert.throws(
    () =>
      helper.execute([
        "--data",
        "/tmp/data",
        "--query",
        "search",
        "--state",
        "top",
        "--message",
        "x",
        "--bogus",
        "1",
      ]),
    /Unknown option/,
  );
  assert.throws(
    () => helper.execute(["--data", "/tmp/data", "--query", "search", "positional"]),
    /Unexpected argument/,
  );
  assert.throws(
    () => helper.execute(["--data", "/tmp/data", "--query"]),
    /argument missing/,
  );
});

test("NormalizedRequestHelper при повторении опции берёт последнее значение", () => {
  const helper = new NormalizedRequestHelper();
  const result = helper.execute([
    "--data",
    "/tmp/data",
    "--query",
    "search",
    "--message",
    "первое",
    "--message",
    "второе",
  ]);

  assert.equal(
    result.request.command === CommandEnum.Search && "message" in result.request
      ? result.request.message
      : null,
    "второе",
  );
});
