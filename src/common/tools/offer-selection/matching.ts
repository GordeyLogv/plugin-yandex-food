const MIN_TOKEN_LENGTH = 3;
const STEM_LENGTH = 4;
const INFLECTION_TAIL_MAX = 2;

const STOP_WORDS = new Set([
  "без",
  "бы",
  "все",
  "всё",
  "где",
  "для",
  "его",
  "ее",
  "если",
  "есть",
  "ещё",
  "еще",
  "заказать",
  "или",
  "их",
  "как",
  "когда",
  "купить",
  "между",
  "мне",
  "меня",
  "можно",
  "мой",
  "моя",
  "мои",
  "надо",
  "над",
  "наш",
  "недорого",
  "нужно",
  "очень",
  "под",
  "про",
  "самая",
  "самое",
  "самый",
  "там",
  "тут",
  "хочу",
  "цена",
  "цены",
  "через",
  "что",
  "чтобы",
  "эта",
  "эти",
  "это",
  "этот",
]);

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function createStem(token: string): string {
  return token.length >= STEM_LENGTH ? token.slice(0, STEM_LENGTH) : token;
}

export function getQueryTokens(query: string): string[] {
  const tokens = normalizeText(query)
    .split(" ")
    .filter(
      (token) =>
        token.length >= MIN_TOKEN_LENGTH &&
        !/^\d+$/.test(token) &&
        !STOP_WORDS.has(token),
    );

  return [...new Set(tokens)];
}

export function titleMatchKind(
  titleWords: string[],
  token: string,
): "strong" | "prefix" | "none" {
  const stem = createStem(token);
  let hasPrefix = false;

  for (const word of titleWords) {
    if (isStrongTitleWord(word, token)) {
      return "strong";
    }

    if (token.length >= STEM_LENGTH && word.startsWith(stem)) {
      hasPrefix = true;
    }
  }

  return hasPrefix ? "prefix" : "none";
}

function isStrongTitleWord(word: string, token: string): boolean {
  if (word === token) {
    return true;
  }

  if (word.startsWith(token)) {
    return word.length - token.length <= INFLECTION_TAIL_MAX;
  }

  return token.length > MIN_TOKEN_LENGTH && word.endsWith(token);
}

export function matchesText(text: string, token: string): boolean {
  return text.split(" ").some((word) => matchesWord(word, token));
}

function matchesWord(word: string, token: string): boolean {
  if (token.length === MIN_TOKEN_LENGTH) {
    return (
      word.startsWith(token) &&
      word.length - token.length <= INFLECTION_TAIL_MAX
    );
  }

  return word.startsWith(createStem(token)) || word.endsWith(token);
}
