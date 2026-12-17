import { inject, injectable } from "inversify";

import type {
  IAuthService,
  ICartPipeline,
  INormalizedSearchCartCommand,
  ISearchCartResult,
  ISearchCartService,
  ISearchResultRepository,
} from "../../../../common/interfaces";

import { SessionProvider } from "../../../../common/enums";

import { TOKENS } from "../../../../di/tokens.js";

@injectable()
export class SearchCartService implements ISearchCartService {
  constructor(
    @inject(TOKENS.SearchResultRepository)
    private readonly searchResultRepository: ISearchResultRepository,
    @inject(TOKENS.AuthService)
    private readonly authService: IAuthService,
    @inject(TOKENS.CartPipeline)
    private readonly cartPipeline: ICartPipeline,
  ) {}

  public async execute(
    normalizedRequest: INormalizedSearchCartCommand,
  ): Promise<ISearchCartResult> {
    const offer = await this.searchResultRepository.getOfferForCart(
      normalizedRequest.searchId,
    );

    if (offer === null) {
      throw new Error(
        `В поиске "${normalizedRequest.searchId}" нет выбранного блюда. Сначала выберите блюдо через --state feedback.`,
      );
    }

    if (offer.status === "in_cart") {
      return {
        searchId: offer.searchId,
        position: offer.position,
        status: "in_cart",
        message: `Товар «${offer.itemTitle}» уже добавлен в корзину и ожидает оплаты.`,
      };
    }

    if (offer.status !== "selected") {
      throw new Error(
        `В поиске "${normalizedRequest.searchId}" нет выбранного блюда. Сначала выберите блюдо через --state feedback.`,
      );
    }

    if (offer.placeSlug.trim() === "") {
      throw new Error(
        "У заведения не указан slug; добавление в корзину невозможно.",
      );
    }

    if (offer.placeBusiness === null || offer.placeBusiness.trim() === "") {
      throw new Error(
        "У заведения не указан тип бизнеса; добавление в корзину невозможно.",
      );
    }

    if (offer.menuItemId === null) {
      throw new Error(
        "Не удалось определить числовой id блюда для корзины. Повторите поиск, чтобы обновить данные меню.",
      );
    }

    if (offer.coordinates === null) {
      throw new Error("У сохранённого поиска нет координат. Повторите поиск.");
    }

    const authState = await this.authService.ensureAuthenticated(
      SessionProvider.YandexFood,
    );
    const cart = await this.cartPipeline.execute(authState.cookies, {
      placeSlug: offer.placeSlug,
      placeBusiness: offer.placeBusiness,
      itemId: offer.menuItemId,
      quantity: 1,
      coordinates: offer.coordinates,
    });

    try {
      await this.searchResultRepository.updateStatus(
        offer.searchId,
        offer.position,
        "in_cart",
      );
    } catch {
      throw new Error(
        "Товар добавлен в корзину, но статус в БД не обновлён. Проверьте корзину перед повторной попыткой.",
      );
    }

    return {
      searchId: offer.searchId,
      position: offer.position,
      status: "in_cart",
      message: `Товар «${offer.itemTitle}» добавлен в корзину и ожидает оплаты.`,
      cartId: cart.cartId,
      positionId: cart.positionId,
      itemId: cart.itemId,
      quantity: cart.quantity,
      total: cart.total,
    };
  }
}
