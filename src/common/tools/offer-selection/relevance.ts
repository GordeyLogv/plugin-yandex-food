import type { IYandexFoodSearchItem } from "../../interfaces";

import { matchesText, normalizeText, titleMatchKind } from "./matching.js";

export type TRelevanceKind =
  | "title-only"
  | "title-and-category"
  | "title-prefix"
  | "category-only";

export function getRelevance(
  item: IYandexFoodSearchItem,
  tokens: string[],
): TRelevanceKind | null {
  if (tokens.length === 0) {
    return null;
  }

  const titleWords = normalizeText(item.title).split(" ");
  const categories = item.categoryNames.map((category) =>
    normalizeText(category),
  );
  let hasCategoryOnly = false;
  let hasPrefixOnly = false;
  let anyInCategory = false;

  for (const token of tokens) {
    const kind = titleMatchKind(titleWords, token);
    const inCategory = categories.some((category) =>
      matchesText(category, token),
    );

    if (kind === "none" && !inCategory) {
      return null;
    }

    if (kind === "none" && inCategory) {
      hasCategoryOnly = true;
    }

    if (kind === "prefix") {
      hasPrefixOnly = true;
    }

    if (inCategory) {
      anyInCategory = true;
    }
  }

  if (hasCategoryOnly) {
    return "category-only";
  }

  if (hasPrefixOnly) {
    return "title-prefix";
  }

  if (anyInCategory) {
    return "title-and-category";
  }

  return "title-only";
}

export function relevanceRank(kind: TRelevanceKind): number {
  switch (kind) {
    case "title-and-category":
    case "title-only":
      return 3;
    case "title-prefix":
      return 2;
    case "category-only":
      return 1;
    default:
      return 0;
  }
}
