import { injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IYandexFoodAddressNormalizationAdapter,
  IYandexFoodNormalizedAddress,
} from "../../../../common/interfaces";

// Геокодирование текста адреса: position = [longitude, latitude].
// Маршрут и схема ответа: .agents/docs/network/geocoding.md
const SUGGEST_URL = "https://eda.yandex.ru/eats/v1/persuggest/v1/suggest";
const REQUEST_TIMEOUT_MS = 60_000;

interface ISuggestResult {
  type: string;
  text: string;
  position: [number, number];
}

interface ISuggestResponse {
  results?: ISuggestResult[];
}

@injectable()
export class YandexFoodAddressNormalizationAdapter implements IYandexFoodAddressNormalizationAdapter {
  async execute(
    page: Page,
    address: string,
  ): Promise<IYandexFoodNormalizedAddress> {
    const response = await page.request.post(SUGGEST_URL, {
      data: {
        action: "user_input",
        type: "a",
        part: address,
        state: { current_mode: "eats" },
      },
      timeout: REQUEST_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();

    if (status < 200 || status >= 300) {
      throw new Error(`Геокодер Яндекс Еды вернул HTTP ${status}`);
    }

    const payload = (await response.json()) as ISuggestResponse;
    const candidate = payload.results?.find(
      (item) =>
        item.type === "address" &&
        Array.isArray(item.position) &&
        item.position.length === 2,
    );

    if (candidate === undefined) {
      throw new Error(`Не удалось определить адрес: ${address}`);
    }

    return {
      fullText: candidate.text.trim(),
      coordinates: {
        longitude: candidate.position[0],
        latitude: candidate.position[1],
      },
    };
  }
}