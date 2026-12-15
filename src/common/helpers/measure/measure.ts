const WEIGHT_PATTERN = /^(\d+(?:\.\d+)?)\s*(г|g|кг|kg|мл|ml|л|l)?$/i;

export function parseRubles(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  const text =
    typeof value === "number"
      ? String(value)
      : value
          .replace(/\s/g, "")
          .replace(",", ".")
          .replace(/[^\d.-]/g, "");

  if (text === "") {
    return null;
  }

  const parsed = Number(text);

  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function parseWeightGrams(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  const match = WEIGHT_PATTERN.exec(String(value).trim().replace(",", "."));

  if (match === null) {
    return null;
  }

  const amount = Number(match[1]);

  if (!Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const unit = (match[2] ?? "г").toLowerCase();

  return unit === "кг" || unit === "kg" || unit === "л" || unit === "l"
    ? amount * 1000
    : amount;
}
