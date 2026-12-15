# Узкие адаптеры

- Один адаптер — одна ответственность. Адаптер делает только свою часть работы и отвечает только за неё.
- Адаптеры не знают друг о друге и не вызывают друг друга. Кто что готовит, а кто пользуется результатом — решает оркестратор.
- Композицию адаптеров размещай в пайплайне: он получает адаптеры через конструктор, а связывание остаётся контейнеру. Композицию пайплайнов выполняет сервис-оркестратор.
- Результат адаптера возвращай, а не пиши в базу или лог из самого адаптера: фиксацию результата делает вызывающий код.
- Благодаря этому адаптеры остаются независимыми, легко тестируемыми и заменяемыми.

## Пример

Сервис достаёт сессию из базы и оркестрирует пайплайны: пайплайн проверки получает куки и проверяет сессию, пайплайн авторизации — проводит вход. Внутри пайплайна браузерный адаптер готовит браузер, адаптер проверки получает его и возвращает статус, адаптер авторизации — состояние сессии.

```ts
@injectable()
export class SessionValidationPipeline implements ISessionValidationPipeline {
  constructor(
    @inject(TOKENS.BrowserHeadlessAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.BrowserCookiesAdapter)
    private readonly browserCookiesAdapter: IBrowserCookiesAdapter,
    @inject(TOKENS.YandexFoodSessionValidationAdapter)
    private readonly sessionValidationAdapter: IYandexFoodSessionValidationAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(cookies: Cookie[]): Promise<SessionValidationStatus> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      const { page: authorizedPage } =
        await this.browserCookiesAdapter.execute(browser, page, cookies);

      return await this.sessionValidationAdapter.execute(authorizedPage);
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }
}
```
