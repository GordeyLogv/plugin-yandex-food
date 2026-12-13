# Стиль кода

- Вместо `if`/`else` используй тернарный оператор, когда обе ветви возвращают значение или выбирают одно из двух выражений, а логика условия проста.

## Пример

```ts
public async getState(provider: SessionProvider): Promise<IYandexFoodAuthState | null> {
  const record = await this.sessionRepository.get(provider);
  return record === null
    ? null
    : (JSON.parse(await this.cipherTool.decrypt(record.stateEncrypted)) as IYandexFoodAuthState);
}
```
