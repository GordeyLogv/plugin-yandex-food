import type { CLI } from "./cli/cli.js";

import { container, TOKENS } from "./di";

async function main(): Promise<void> {
  const cli = container.get<CLI>(TOKENS.CLI);
  await cli.run(process.argv.slice(2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
