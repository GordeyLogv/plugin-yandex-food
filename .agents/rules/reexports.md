# Правила реэкспорта

- В `index.ts` рядом с файлами явно указывай экспортируемые имена и путь к конкретному файлу: `export { Name } from './file.js'` или `export type { IName } from './file.js'` для типов.
- В `index.ts`, который объединяет экспорты подпапок, используй `export *` для каждой подпапки: `export * from './folder/index.js'`.

## Примеры

Рядом с файлом интерфейса — конкретный экспорт:

```ts
// src/common/interfaces/command/index.ts
export type { ICommand } from "./command.interface.js";
```

Для объединения подпапок — экспорт всего их содержимого:

```ts
// src/common/interfaces/index.ts
export * from "./command/index.js";
export * from "./command-agregator/index.js";
```
