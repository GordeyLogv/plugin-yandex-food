import "reflect-metadata";
import type { StatementSync } from "node:sqlite";
import { Container } from "inversify";

import type {
  IAuthPipeline,
  IAuthService,
  IBrowserAdapter,
  IBrowserCloseAdapter,
  IBrowserCookiesAdapter,
  ICipherTool,
  ICommand,
  ICommandAgregator,
  ICreateStorageTool,
  IDatabase,
  IDatabaseTool,
  IEnrichmentPipeline,
  IMigrationTool,
  INormalizedRequestHelper,
  IOfferSelectionTool,
  IQueueTool,
  IRetryTool,
  ISearchCompactResultMapper,
  ISearchPipeline,
  ISearchService,
  ISessionRepository,
  ISessionValidationPipeline,
  IYandexFoodAddressNormalizationAdapter,
  IYandexFoodAddressesAdapter,
  IYandexFoodAuthAdapter,
  IYandexFoodMenuAdapter,
  IYandexFoodPlaceCardAdapter,
  IYandexFoodSearchAdapter,
  IYandexFoodSessionValidationAdapter,
} from "../common/interfaces";

import { CLI } from "../cli/cli.js";

import { Storage } from "../storage";

import { AuthPipeline, AuthService, BrowserCloseAdapter, BrowserCookiesAdapter, BrowserHeadlessAdapter, BrowserVisibleAdapter, CommandAgregator, EnrichmentPipeline, SearchCommand, SearchPipeline, SearchService, SessionRepository, SessionValidationPipeline, YandexFoodAddressNormalizationAdapter, YandexFoodAddressesAdapter, YandexFoodAuthAdapter, YandexFoodMenuAdapter, YandexFoodPlaceCardAdapter, YandexFoodSearchAdapter, YandexFoodSessionValidationAdapter } from "../adapters";

import { NormalizedRequestHelper } from "../common/helpers";

import { SearchCompactResultMapper } from "../common/mappers";


import { CipherTool } from "../common/tools/cipher";
import { OfferSelectionTool } from "../common/tools/offer-selection";
import { QueueTool } from "../common/tools/queue";
import { RetryTool } from "../common/tools/retry";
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
container.bind<IRetryTool>(TOKENS.RetryTool).to(RetryTool);
container.bind<IQueueTool>(TOKENS.QueueTool).to(QueueTool);
container.bind<IOfferSelectionTool>(TOKENS.OfferSelectionTool).to(OfferSelectionTool);
container.bind<ISearchCompactResultMapper>(TOKENS.SearchCompactResultMapper).to(SearchCompactResultMapper);
container.bind<IDatabase>(TOKENS.Database).toDynamicValue(
  (): IDatabase => ({
    prepare: (sql: string): StatementSync => container.get<Storage>(TOKENS.Storage).getDatabase().prepare(sql),
  }),
);
container.bind<ISessionRepository>(TOKENS.SessionRepository).to(SessionRepository);
container.bind<IAuthService>(TOKENS.AuthService).to(AuthService);
container.bind<ISearchService>(TOKENS.SearchService).to(SearchService);
container.bind<ICommandAgregator>(TOKENS.CommandAgregator).to(CommandAgregator);
container
  .bind<INormalizedRequestHelper>(TOKENS.NormalizedRequestHelper)
  .to(NormalizedRequestHelper);
container
  .bind<IYandexFoodAuthAdapter>(TOKENS.YandexFoodAuthAdapter)
  .to(YandexFoodAuthAdapter);
container
  .bind<IYandexFoodAddressNormalizationAdapter>(
    TOKENS.YandexFoodAddressNormalizationAdapter,
  )
  .to(YandexFoodAddressNormalizationAdapter);
container
  .bind<IYandexFoodAddressesAdapter>(TOKENS.YandexFoodAddressesAdapter)
  .to(YandexFoodAddressesAdapter);
container
  .bind<IYandexFoodMenuAdapter>(TOKENS.YandexFoodMenuAdapter)
  .to(YandexFoodMenuAdapter);
container
  .bind<IYandexFoodPlaceCardAdapter>(TOKENS.YandexFoodPlaceCardAdapter)
  .to(YandexFoodPlaceCardAdapter);
container
  .bind<IYandexFoodSearchAdapter>(TOKENS.YandexFoodSearchAdapter)
  .to(YandexFoodSearchAdapter);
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
container.bind<IAuthPipeline>(TOKENS.AuthPipeline).to(AuthPipeline);
container.bind<ISearchPipeline>(TOKENS.SearchPipeline).to(SearchPipeline);
container
  .bind<IEnrichmentPipeline>(TOKENS.EnrichmentPipeline)
  .to(EnrichmentPipeline);
container
  .bind<ISessionValidationPipeline>(TOKENS.SessionValidationPipeline)
  .to(SessionValidationPipeline);
container.bind<ICommand>(TOKENS.Commands).to(SearchCommand);
