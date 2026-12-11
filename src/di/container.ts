import "reflect-metadata";
import { Container } from "inversify";

import type {
  ICommand,
  ICommandAgregator,
  ICreateStorageTool,
  IDatabaseTool,
  IMigrationTool,
  INormalizedRequestHelper,
  IYandexFoodAuthTool,
} from "../common/interfaces";

import { CLI } from "../cli/cli.js";

import { Storage } from "../storage";

import { CommandAgregator, SearchCommand } from "../adapters";

import { NormalizedRequestHelper } from "../common/helpers";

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
container.bind<ICommandAgregator>(TOKENS.CommandAgregator).to(CommandAgregator);
container
  .bind<INormalizedRequestHelper>(TOKENS.NormalizedRequestHelper)
  .to(NormalizedRequestHelper);
container
  .bind<IYandexFoodAuthTool>(TOKENS.YandexFoodAuthTool)
  .to(YandexFoodAuthTool);
container.bind<ICommand>(TOKENS.Commands).to(SearchCommand);
