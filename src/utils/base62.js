const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const offset = 100000n;

export function encodeBase62(bigIntId) {
  if (typeof bigIntId !== "bigint" || bigIntId < 0n) {
    throw new TypeError("bigIntId must be a non-negative bigint");
  }

  let value = bigIntId + offset;
  let encoded = "";

  while (value > 0n) {
    encoded = alphabet[Number(value % 62n)] + encoded;
    value /= 62n;
  }

  return encoded;
}
