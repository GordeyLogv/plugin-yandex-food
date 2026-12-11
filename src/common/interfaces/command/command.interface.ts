export interface ICommand {
  execute(request: string): Promise<string>;
}
