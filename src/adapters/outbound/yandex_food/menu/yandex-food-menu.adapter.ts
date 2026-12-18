import { inject, injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IRetryTool,
  IYandexFoodCoordinates,
  IYandexFoodMenuAdapter,
  IYandexFoodMenuNutritionItem,
  IYandexFoodNutrients,
} from "../../../../common/interfaces";

import { createDeviceId, parseWeightGrams } from "../../../../common/helpers";

import { TOKENS } from "../../../../di/tokens.js";

// Меню: один запрос на заведение, КБЖУ приходят только с заголовком x-device-id.
// Маршрут и схема ответа: .agents/docs/network/search.md
const MENU_URL = "https://eda.yandex.ru/api/v2/menu/retrieve";
const REQUEST_TIMEOUT_MS = 60_000;
const DEVICE_ID = createDeviceId();

interface IMenuNutrientValue {
  value?: string;
}

interface IMenuNutrientsResponse {
  calories?: IMenuNutrientValue;
  proteins?: IMenuNutrientValue;
  fats?: IMenuNutrientValue;
  carbohydrates?: IMenuNutrientValue;
  description?: { value?: string };
}

interface IMenuItemResponse {
  id?: number;
  publicId?: string | null;
  weight?: string | null;
  measure?: { value?: string | number; measure_unit?: string };
  nutrients_detailed?: IMenuNutrientsResponse;
}

interface IMenuCategoryResponse {
  name?: string;
  items?: IMenuItemResponse[];
}

interface IMenuResponse {
  payload?: { categories?: IMenuCategoryResponse[] };
}

class HttpStatusError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpStatusError";
  }
}

function isRetryable(error: unknown): boolean {
  return error instanceof HttpStatusError
    ? error.status === 429 || error.status >= 500
    : true;
}

@injectable()
export class YandexFoodMenuAdapter implements IYandexFoodMenuAdapter {
  constructor(
    @inject(TOKENS.RetryTool)
    private readonly retryTool: IRetryTool,
  ) {}

  public async execute(
    page: Page,
    placeSlug: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodMenuNutritionItem[]> {
    return this.retryTool.execute(
      () => this.requestMenu(page, placeSlug, coordinates),
      isRetryable,
    );
  }

  private async requestMenu(
    page: Page,
    placeSlug: string,
    coordinates: IYandexFoodCoordinates,
  ): Promise<IYandexFoodMenuNutritionItem[]> {
    const response = await page.request.get(
      `${MENU_URL}/${encodeURIComponent(placeSlug)}`,
      {
        params: {
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          autoTranslate: "false",
        },
        headers: { "x-device-id": DEVICE_ID },
        timeout: REQUEST_TIMEOUT_MS,
        failOnStatusCode: false,
      },
    );
    const status = response.status();

    if (status < 200 || status >= 300) {
      throw new HttpStatusError(status, `Меню Яндекс Еды вернуло HTTP ${status}`);
    }

    const payload = (await response.json()) as IMenuResponse;

    return (
      payload.payload?.categories?.flatMap((category) =>
        category.items?.map((item) =>
          this.mapItem(item, category.name),
        ) ?? [],
      ) ?? []
    );
  }

  private mapItem(
    item: IMenuItemResponse,
    categoryName?: string,
  ): IYandexFoodMenuNutritionItem {
    const sourceDescription =
      item.nutrients_detailed?.description?.value ?? null;

    return {
      publicId: typeof item.publicId === "string" ? item.publicId : null,
      weightGrams: this.mapWeightGrams(item),
      nutrients: this.mapNutrients(item.nutrients_detailed),
      isEstimated: sourceDescription !== null,
      sourceDescription,
      categoryNames:
        categoryName === undefined || categoryName === ""
          ? []
          : [categoryName],
      menuItemId: typeof item.id === "number" ? item.id : null,
    };
  }

  private mapWeightGrams(item: IMenuItemResponse): number | null {
    const measure = item.measure;

    return measure?.measure_unit === undefined
      ? parseWeightGrams(item.weight)
      : parseWeightGrams(`${measure.value ?? ""} ${measure.measure_unit}`);
  }

  private mapNutrients(
    response: IMenuNutrientsResponse | undefined,
  ): IYandexFoodNutrients | null {
    return response === undefined
      ? null
      : {
          calories: this.toNumber(response.calories?.value),
          proteins: this.toNumber(response.proteins?.value),
          fats: this.toNumber(response.fats?.value),
          carbohydrates: this.toNumber(response.carbohydrates?.value),
        };
  }

  private toNumber(value: string | number | undefined): number | null {
    if (value === undefined) {
      return null;
    }

    const parsed = Number(
      typeof value === "string" ? value.replace(",", ".") : value,
    );

    return Number.isFinite(parsed) ? parsed : null;
  }
}
