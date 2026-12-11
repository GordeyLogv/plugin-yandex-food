import "reflect-metadata";
import { Container } from "inversify";

import { CLI } from "../cli/cli.js";
import { CommandAgregator } from "../cli/command-agregator.js";
import { NormalizedRequestHelper } from "../common/helpers";
import type { ICommandAgregator, INormalizedRequestHelper } from "../common/interfaces";
import { TOKENS } from "./tokens.js";

export const container = new Container();

container.bind<CLI>(TOKENS.CLI).to(CLI);
container.bind<ICommandAgregator>(TOKENS.CommandAgregator).to(CommandAgregator);
container.bind<INormalizedRequestHelper>(TOKENS.NormalizedRequestHelper).to(NormalizedRequestHelper);
