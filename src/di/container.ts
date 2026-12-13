import "reflect-metadata";
import type { StatementSync } from "node:sqlite";
import { Container } from "inversify";

import type {
  ICipherTool,
  ICommand,
  ICommandAgregator,
  ICreateStorageTool,
  IDatabase,
  IDatabaseTool,
  IMigrationTool,
  INormalizedRequestHelper,
  ISessionRepository,
  ISessionService,
  IYandexFoodAuthTool,
} from "../common/interfaces";

import { CLI } from "../cli/cli.js";

import { Storage } from "../storage";

import { CommandAgregator, SearchCommand, SessionRepository, SessionService } from "../adapters";

import { NormalizedRequestHelper } from "../common/helpers";


import { CipherTool } from "../common/tools/core/cipher";
import { CreateStorageTool, DatabaseTool, MigrationTool } from "../common/tools/core/storage";
import { YandexFoodAuthTool } from "../common/tools/sources/yandex_food/auth";

import { Plugin } from "../plugin.js";

import { TOKENS } from "./tokens.js";

export const container = new Container();

container.bind<Plugin>(TOKENS.Plugin).to(Plugin);
container.bind<CLI>(TOKENS.CLI).to(CLI);
container.bind<Storage>(TOKENS.Storage).to(Storage).inSingletonScope();
container.bind<ICreateStorageTool>(TOKENS.CreateStorageTool).to(CreateStorageTool);
container.bind<IDatabaseTool>(TOKENS.DatabaseTool).to(DatabaseTool);
container.bind<IMigrationTool>(TOKENS.MigrationTool).to(MigrationTool);
container.bind<ICipherTool>(TOKENS.CipherTool).to(CipherTool);
container.bind<IDatabase>(TOKENS.Database).toDynamicValue(
  (): IDatabase => ({
    prepare: (sql: string): StatementSync => container.get<Storage>(TOKENS.Storage).getDatabase().prepare(sql),
  }),
);
container.bind<ISessionRepository>(TOKENS.SessionRepository).to(SessionRepository);
container.bind<ISessionService>(TOKENS.SessionService).to(SessionService);
container.bind<ICommandAgregator>(TOKENS.CommandAgregator).to(CommandAgregator);
container
  .bind<INormalizedRequestHelper>(TOKENS.NormalizedRequestHelper)
  .to(NormalizedRequestHelper);
container
  .bind<IYandexFoodAuthTool>(TOKENS.YandexFoodAuthTool)
  .to(YandexFoodAuthTool);
container.bind<ICommand>(TOKENS.Commands).to(SearchCommand);
