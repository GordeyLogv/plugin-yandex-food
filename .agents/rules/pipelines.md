# Пайплайны

- Пайплайн — узкий оркестратор outbound-адаптеров: он получает адаптеры через конструктор и выстраивает из них одну операцию.
- Одна задача — один пайплайн: авторизация и проверка авторизации — разные пайплайны. Новую операцию оформляй новым пайплайном, а не ветвлением в существующем.
- Пайплайн принимает и возвращает данные предметной области (куки, состояние сессии, статус проверки), а не браузер, страницу или объекты адаптеров.
- Пайплайн владеет жизненным циклом браузера: создаёт его, передаёт нужным адаптерам и закрывает в `finally`.
- Пайплайн не знает о вызывающем сервисе, провайдере сессии, репозитории, шифровании и базе. Сохранение результата — задача сервиса.
- Пайплайны не вызывают друг друга и не вызывают сервисы. Композицию пайплайнов выполняет сервис-оркестратор.
- Адаптеры остаются узкими: пайплайн только связывает их входы и выходы.

## Пример

```ts
@injectable()
export class AuthPipeline implements IAuthPipeline {
  constructor(
    @inject(TOKENS.BrowserVisibleAdapter)
    private readonly browserAdapter: IBrowserAdapter,
    @inject(TOKENS.YandexFoodAuthAdapter)
    private readonly authAdapter: IYandexFoodAuthAdapter,
    @inject(TOKENS.BrowserCloseAdapter)
    private readonly browserCloseAdapter: IBrowserCloseAdapter,
  ) {}

  public async execute(): Promise<IYandexFoodAuthState> {
    const { browser, page } = await this.browserAdapter.execute();

    try {
      return await this.authAdapter.execute(page);
    } finally {
      await this.browserCloseAdapter.execute(browser);
    }
  }
}
```
