import "reflect-metadata";
import type { StatementSync } from "node:sqlite";
import { Container } from "inversify";

import type {
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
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
  IYandexFoodAuthAdapter,
  IYandexFoodSessionValidationAdapter,
} from "../common/interfaces";

import { CLI } from "../cli/cli.js";

import { Storage } from "../storage";

import { BrowserCloseAdapter, BrowserCookiesAdapter, BrowserHeadlessAdapter, BrowserVisibleAdapter, CommandAgregator, SearchCommand, SessionRepository, SessionService, YandexFoodAuthAdapter, YandexFoodSessionValidationAdapter } from "../adapters";

import { NormalizedRequestHelper } from "../common/helpers";


import { CipherTool } from "../common/tools/cipher";
import { CreateStorageTool, DatabaseTool, MigrationTool } from "../common/tools/storage";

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
  .bind<IYandexFoodAuthAdapter>(TOKENS.YandexFoodAuthAdapter)
  .to(YandexFoodAuthAdapter);
container
  .bind<IBrowserCookiesAdapter>(TOKENS.BrowserCookiesAdapter)
  .to(BrowserCookiesAdapter);
container
  .bind<IBrowserAdapter>(TOKENS.BrowserVisibleAdapter)
  .to(BrowserVisibleAdapter);
container
  .bind<IBrowserAdapter>(TOKENS.BrowserHeadlessAdapter)
  .to(BrowserHeadlessAdapter);
container
  .bind<IBrowserCloseAdapter>(TOKENS.BrowserCloseAdapter)
  .to(BrowserCloseAdapter);
container
  .bind<IYandexFoodSessionValidationAdapter>(TOKENS.YandexFoodSessionValidationAdapter)
  .to(YandexFoodSessionValidationAdapter);
container.bind<ICommand>(TOKENS.Commands).to(SearchCommand);
