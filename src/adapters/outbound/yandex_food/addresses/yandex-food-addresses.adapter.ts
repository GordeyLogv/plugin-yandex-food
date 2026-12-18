import { injectable } from "inversify";
import type { Page } from "playwright";

import type {
  IYandexFoodAddressesAdapter,
  IYandexFoodProfileAddress,
} from "../../../../common/interfaces";

// Адреса профиля: type.id === 1 — домашний адрес.
// Маршрут и схема ответа: .agents/docs/network/auth.md
const ADDRESSES_URL = "https://eda.yandex.ru/api/v3/user/addresses";
const REQUEST_TIMEOUT_MS = 60_000;

interface IUserAddressResponse {
  type: { id: number };
  full_text: string;
  location: { latitude: number; longitude: number };
}

@injectable()
export class YandexFoodAddressesAdapter implements IYandexFoodAddressesAdapter {
  async execute(page: Page): Promise<IYandexFoodProfileAddress[]> {
    const response = await page.request.get(ADDRESSES_URL, {
      timeout: REQUEST_TIMEOUT_MS,
      failOnStatusCode: false,
    });
    const status = response.status();

    if (status === 401 || status === 403) {
      throw new Error("Сессия Яндекс Еды не авторизована");
    }

    if (status < 200 || status >= 300) {
      throw new Error(
        `Не удалось получить адреса пользователя: HTTP ${status}`,
      );
    }

    const payload: unknown = await response.json();

    if (!Array.isArray(payload)) {
      throw new Error("Неожиданный ответ сервиса адресов Яндекс Еды");
    }

    return payload.flatMap((item) => {
      const address = item as Partial<IUserAddressResponse>;
      const location = address.location;

      return typeof address.type?.id === "number" &&
        typeof address.full_text === "string" &&
        typeof location?.latitude === "number" &&
        typeof location?.longitude === "number"
        ? [
            {
              typeId: address.type.id,
              fullText: address.full_text,
              coordinates: {
                latitude: location.latitude,
                longitude: location.longitude,
              },
            },
          ]
        : [];
    });
  }
}