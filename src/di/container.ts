import "reflect-metadata";
import { Container } from "inversify";

import type {
  ICommand,
  ICommandAgregator,
  INormalizedRequestHelper,
  IYandexFoodAuthTool,
} from "../common/interfaces";

import { CLI } from "../cli/cli.js";

import { CommandAgregator, SearchCommand } from "../adapters";

import { NormalizedRequestHelper } from "../common/helpers";
import { YandexFoodAuthTool } from "../common/tools/sources/yandex_food/auth";

import { Plugin } from "../plugin.js";

import { TOKENS } from "./tokens.js";

export const container = new Container();

container.bind<Plugin>(TOKENS.Plugin).to(Plugin);
container.bind<CLI>(TOKENS.CLI).to(CLI);
container.bind<ICommandAgregator>(TOKENS.CommandAgregator).to(CommandAgregator);
container.bind<INormalizedRequestHelper>(TOKENS.NormalizedRequestHelper).to(NormalizedRequestHelper);
container.bind<IYandexFoodAuthTool>(TOKENS.YandexFoodAuthTool).to(YandexFoodAuthTool);
container.bind<ICommand>(TOKENS.Commands).to(SearchCommand);
