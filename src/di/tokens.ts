export const TOKENS = {
  Plugin: Symbol.for('Plugin'),
  CLI: Symbol.for('CLI'),
  Storage: Symbol.for('Storage'),
  CreateStorageTool: Symbol.for('CreateStorageTool'),
  DatabaseTool: Symbol.for('DatabaseTool'),
  CommandAgregator: Symbol.for('CommandAgregator'),
  Commands: Symbol.for('Commands'),
  NormalizedRequestHelper: Symbol.for('NormalizedRequestHelper'),
  YandexFoodAuthTool: Symbol.for('YandexFoodAuthTool'),
} as const;
