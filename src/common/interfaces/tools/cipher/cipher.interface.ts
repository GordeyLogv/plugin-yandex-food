export interface ICipherTool {
  encrypt(plaintext: string): Promise<Buffer>;
  decrypt(encrypted: Buffer): Promise<string>;
}
