const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const BLOCK_LENGTHS = [10, 12, 11, 13];

export function createDeviceId(): string {
  return BLOCK_LENGTHS.map((length) => createBlock(length)).join("-");
}

function createBlock(length: number): string {
  let block = "";

  for (let index = 0; index < length; index += 1) {
    block += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length));
  }

  return block;
}
