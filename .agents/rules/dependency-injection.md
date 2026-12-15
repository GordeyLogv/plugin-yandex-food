# Контейнер и зависимости

- Для внедрения зависимостей используй Inversify и существующий контейнер в `src/di/container.ts`. Подключение `reflect-metadata` должно выполняться до использования декорированных классов.
- Классы, которые создаёт контейнер, помечай `@injectable()`. Передавай их зависимости через конструктор, используя `@inject(TOKENS.Имя)` для каждого токена.
- В команду внедряй только её собственный сервис. Слой репозитория внедряется в слой сервиса, а не в команду. Если сервису команды нужен другой сервис, внедряй его в сервис команды, а не в команду.
- Токены объявляй централизованно в `src/di/tokens.ts` внутри `TOKENS` через `Symbol.for('Имя')`. Для каждой отдельной зависимости используй уникальное и понятное имя.
- Регистрируй зависимости в `src/di/container.ts`, связывая токен с реализацией. Если есть интерфейс, указывай его как тип регистрации; интерфейсы используй как контракты зависимостей, а токены — для их поиска во время выполнения.
- Получай корневые объекты из контейнера в точке сборки приложения. Внутри классов получай зависимости через конструктор, а не обращайся к контейнеру напрямую.
- Не меняй область жизни зависимостей без необходимости: явно выбирай singleton или другой режим только когда этого требует поведение приложения.
- После изменения регистраций проверь компиляцию и, если добавлена новая цепочка зависимостей, получение объекта из контейнера.

## Пример

Условный сервис `SearchService` реализует `ISearchService` и нужен классу `CLI`.

```ts
// src/di/tokens.ts
export const TOKENS = {
  CLI: Symbol.for("CLI"),
  SearchService: Symbol.for("SearchService"),
} as const;
```

```ts
// src/cli/cli.ts (фрагмент)
import { inject, injectable } from "inversify";
import type { ISearchService } from "../common/index.js";
import { TOKENS } from "../di/tokens.js";

@injectable()
export class CLI {
  constructor(
    @inject(TOKENS.SearchService) private readonly search: ISearchService,
  ) {}
}
```

```ts
// src/di/container.ts (фрагмент; импорты классов и интерфейса опущены)
import "reflect-metadata";
import { Container } from "inversify";
import { TOKENS } from "./tokens.js";

export const container = new Container();
container.bind<ISearchService>(TOKENS.SearchService).to(SearchService);
container.bind<CLI>(TOKENS.CLI).to(CLI);
```

`SearchService` также должен быть помечен `@injectable()`. В точке сборки приложения CLI можно получить через `container.get<CLI>(TOKENS.CLI)`; контейнер передаст ему зарегистрированный сервис.
