import { injectable } from "inversify";

import type {
  IProfileLastOrder,
  IProfilePeriodStatistics,
  IProfileResult,
  IProfileSeries,
  IProfileStatisticsRow,
  IProfileStatisticsTool,
  ProfilePeriodKey,
} from "../../interfaces";

interface IPeriodConfig {
  key: ProfilePeriodKey;
  durationMs: number;
}

interface INutritionTotals {
  calories: number | null;
  proteins: number | null;
  fats: number | null;
  carbohydrates: number | null;
  counted: number;
  estimatedShare: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIODS: IPeriodConfig[] = [
  { key: "24h", durationMs: 24 * 60 * 60 * 1000 },
  { key: "72h", durationMs: 72 * 60 * 60 * 1000 },
  { key: "7d", durationMs: 7 * DAY_MS },
  { key: "30d", durationMs: 30 * DAY_MS },
];

@injectable()
export class ProfileStatisticsTool implements IProfileStatisticsTool {
  public execute(
    rows: IProfileStatisticsRow[],
    now: Date,
  ): IProfileResult {
    const nowTime = now.getTime();
    const validRows = rows.filter((row) => {
      const placedAt = Date.parse(row.placedAt);

      return !Number.isNaN(placedAt) && placedAt <= nowTime;
    });

    return {
      periods: PERIODS.map((period) =>
        this.calculatePeriod(validRows, period, now),
      ),
      series: this.calculateSeries(validRows, now),
      lastOrder: this.calculateLastOrder(validRows),
    };
  }

  private calculatePeriod(
    rows: IProfileStatisticsRow[],
    period: IPeriodConfig,
    now: Date,
  ): IProfilePeriodStatistics {
    const threshold = now.getTime() - period.durationMs;
    const periodRows = rows.filter(
      (row) => Date.parse(row.placedAt) >= threshold,
    );
    const ordered = periodRows.filter((row) => row.status === "ordered");
    const canceled = periodRows.filter((row) => row.status === "canceled");
    const orderedCount = ordered.length;
    const canceledCount = canceled.length;
    const cancelRate =
      orderedCount + canceledCount === 0
        ? null
        : this.round1(
            (canceledCount / (orderedCount + canceledCount)) * 100,
          );
    const uniqueOrders = this.collectUniqueOrders(ordered);
    const totalSpent = this.round2(
      [...uniqueOrders.values()].reduce<number>(
        (sum, totalPrice) => sum + (totalPrice ?? 0),
        0,
      ),
    );
    const nutrition = this.calculateNutrition(ordered);

    return {
      key: period.key,
      orderedCount,
      canceledCount,
      cancelRate,
      totalSpent,
      currencySign: this.resolveCurrencySign(ordered),
      calories: nutrition.calories,
      proteins: nutrition.proteins,
      fats: nutrition.fats,
      carbohydrates: nutrition.carbohydrates,
      nutritionCounted: nutrition.counted,
      estimatedShare: nutrition.estimatedShare,
      favoriteStrategy: this.favoriteValues(
        ordered.map((row) => ({
          key: row.strategy,
          label: row.strategy,
        })),
      ),
      favoriteAddress: this.favoriteValues(
        ordered
          .map((row) => row.deliveryAddress?.trim() ?? "")
          .filter((value) => value !== "")
          .map((value) => ({ key: value, label: value })),
      ),
      favoritePlace: this.favoriteValues(
        ordered.map((row) => ({
          key: row.placeSlug,
          label: row.placeTitle,
        })),
      ),
      favoriteItem: this.favoriteValues(
        ordered.map((row) => ({
          key: this.normalizeText(row.itemTitle),
          label: row.itemTitle,
        })),
      ),
      favoriteCategory: this.favoriteValues(
        ordered
          .map((row) => row.primaryCategory?.trim() ?? "")
          .filter((value) => value !== "")
          .map((value) => ({ key: value, label: value })),
      ),
    };
  }

  private collectUniqueOrders(
    rows: IProfileStatisticsRow[],
  ): Map<string, number | null> {
    const orders = new Map<string, number | null>();

    for (const row of rows) {
      if (!orders.has(row.orderNumber)) {
        orders.set(row.orderNumber, row.totalPrice);
      }
    }

    return orders;
  }

  private resolveCurrencySign(rows: IProfileStatisticsRow[]): string | null {
    const withPrice = rows.find(
      (row) => row.totalPrice !== null && row.currencySign !== null,
    );

    if (withPrice !== undefined) {
      return withPrice.currencySign;
    }

    const withCurrency = rows.find((row) => row.currencySign !== null);

    return withCurrency?.currencySign ?? null;
  }

  private calculateNutrition(
    rows: IProfileStatisticsRow[],
  ): INutritionTotals {
    let counted = 0;
    let estimated = 0;
    let calories = 0;
    let proteins = 0;
    let fats = 0;
    let carbohydrates = 0;
    let hasCalories = false;
    let hasProteins = false;
    let hasFats = false;
    let hasCarbohydrates = false;

    for (const row of rows) {
      const weightGrams = row.weightGrams;
      const isEstimated = row.isEstimated;

      if (weightGrams === null || isEstimated === null) {
        continue;
      }

      if (
        row.calories === null &&
        row.proteins === null &&
        row.fats === null &&
        row.carbohydrates === null
      ) {
        continue;
      }

      counted += 1;

      if (isEstimated) {
        estimated += 1;
      }

      const factor = weightGrams / 100;

      if (row.calories !== null) {
        calories += row.calories * factor;
        hasCalories = true;
      }

      if (row.proteins !== null) {
        proteins += row.proteins * factor;
        hasProteins = true;
      }

      if (row.fats !== null) {
        fats += row.fats * factor;
        hasFats = true;
      }

      if (row.carbohydrates !== null) {
        carbohydrates += row.carbohydrates * factor;
        hasCarbohydrates = true;
      }
    }

    return {
      calories: hasCalories ? this.round1(calories) : null,
      proteins: hasProteins ? this.round1(proteins) : null,
      fats: hasFats ? this.round1(fats) : null,
      carbohydrates: hasCarbohydrates ? this.round1(carbohydrates) : null,
      counted,
      estimatedShare:
        counted === 0
          ? null
          : this.round1((estimated / counted) * 100),
    };
  }

  private favoriteValues(
    entries: Array<{ key: string; label: string }>,
  ): string[] {
    const counts = new Map<string, { count: number; label: string }>();

    for (const entry of entries) {
      const key = entry.key.trim();

      if (key === "") {
        continue;
      }

      const existing = counts.get(key);

      if (existing === undefined) {
        counts.set(key, { count: 1, label: entry.label });
      } else {
        existing.count += 1;
      }
    }

    if (counts.size === 0) {
      return [];
    }

    let max = 0;

    for (const value of counts.values()) {
      if (value.count > max) {
        max = value.count;
      }
    }

    return [...counts.values()]
      .filter((value) => value.count === max)
      .map((value) => value.label);
  }

  private calculateSeries(
    rows: IProfileStatisticsRow[],
    now: Date,
  ): IProfileSeries {
    const days = new Set<number>();

    for (const row of rows) {
      if (row.status !== "ordered") {
        continue;
      }

      const date = new Date(row.placedAt);

      if (!Number.isNaN(date.getTime())) {
        days.add(this.toLocalDayNumber(date));
      }
    }

    if (days.size === 0) {
      return { current: 0, best: 0 };
    }

    const sorted = [...days].sort((left, right) => left - right);
    let best = 1;
    let run = 1;

    for (let index = 1; index < sorted.length; index += 1) {
      if (sorted[index] === sorted[index - 1] + 1) {
        run += 1;
        best = Math.max(best, run);
      } else {
        run = 1;
      }
    }

    const today = this.toLocalDayNumber(now);
    const last = sorted[sorted.length - 1];
    let current = 0;

    if (last === today || last === today - 1) {
      current = 1;

      for (let index = sorted.length - 2; index >= 0; index -= 1) {
        if (sorted[index] === sorted[index + 1] - 1) {
          current += 1;
        } else {
          break;
        }
      }
    }

    return { current, best };
  }

  private toLocalDayNumber(date: Date): number {
    return (
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS
    );
  }

  private calculateLastOrder(
    rows: IProfileStatisticsRow[],
  ): IProfileLastOrder | null {
    const ordered = rows.filter((row) => row.status === "ordered");

    if (ordered.length === 0) {
      return null;
    }

    let latest = ordered[0];
    let latestTime = Date.parse(latest.placedAt);

    for (const row of ordered) {
      const time = Date.parse(row.placedAt);

      if (time > latestTime) {
        latest = row;
        latestTime = time;
      }
    }

    const orderRows = ordered.filter(
      (row) => row.orderNumber === latest.orderNumber,
    );
    const seenTitles = new Set<string>();
    const items: string[] = [];

    for (const row of orderRows) {
      if (!seenTitles.has(row.itemTitle)) {
        seenTitles.add(row.itemTitle);
        items.push(row.itemTitle);
      }
    }

    return {
      placedAt: latest.placedAt,
      placeTitle: latest.placeTitle,
      totalPrice: latest.totalPrice,
      currencySign: latest.currencySign,
      items,
    };
  }

  private normalizeText(value: string): string {
    return value
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  }

  private round1(value: number): number {
    return Math.round(value * 10) / 10;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
