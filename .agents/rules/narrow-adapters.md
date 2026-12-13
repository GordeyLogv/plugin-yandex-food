# Узкие адаптеры

- Один адаптер — одна ответственность. Адаптер делает только свою часть работы и отвечает только за неё.
- Адаптеры не знают друг о друге и не вызывают друг друга. Кто что готовит, а кто пользуется результатом — решает оркестратор.
- Композицию адаптеров и владение их жизненным циклом размещай в сервисе-оркестраторе: он получает зависимости через конструктор, связывание остаётся контейнеру.
- Результат адаптера возвращай, а не пиши в базу или лог из самого адаптера: фиксацию результата делает вызывающий код.
- Благодаря этому адаптеры остаются независимыми, легко тестируемыми и заменяемыми.

## Пример

Сервис достаёт сессию из базы и оркестрирует адаптеры: браузерный адаптер готовит браузер, адаптер валидации получает его и проверяет сессию, адаптер авторизации — проводит вход.

```ts
public async ensureAuthenticated(provider: SessionProvider): Promise<IYandexFoodAuthState> {
  const state = await this.getState(provider);

  if (state !== null) {
    const { browser, page } = await this.browserAdapter.execute();
    const status = await this.sessionValidationAdapter.execute(browser, page, state);
    await this.sessionRepository.markChecked(provider, status);

    if (status === SessionValidationStatus.Active) {
      return state;
    }
  }

  return this.authenticate(provider);
}
```
