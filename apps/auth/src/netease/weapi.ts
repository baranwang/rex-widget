const PRESET_KEY = "0CoJUm6Qyw8W8jud";
const IV = "0102030405060708";
const RSA_MODULUS = BigInt(
  "0x00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7",
);
const RSA_EXPONENT = 0x10001n;
const BASE62 = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

async function aesCbcBase64(text: string, key: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey("raw", encoder.encode(key), "AES-CBC", false, ["encrypt"]);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-CBC", iv: encoder.encode(IV) },
    cryptoKey,
    encoder.encode(text),
  );
  return toBase64(new Uint8Array(cipher));
}

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  let b = base % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) {
      result = (result * b) % modulus;
    }
    b = (b * b) % modulus;
    e >>= 1n;
  }
  return result;
}

/** 网易云 weapi 的无填充 RSA：反转后的密钥按大端整数做 m^e mod n，输出 256 位十六进制 */
export function rsaEncryptSecretKey(secretKey: string): string {
  const reversed = [...secretKey].reverse().join("");
  const hex = [...encoder.encode(reversed)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return modPow(BigInt(`0x${hex}`), RSA_EXPONENT, RSA_MODULUS)
    .toString(16)
    .padStart(256, "0");
}

export function randomSecretKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => BASE62[b % BASE62.length]).join("");
}

export async function encodeWeapiPayload(
  payload: Record<string, unknown>,
  secretKey = randomSecretKey(),
): Promise<{ params: string; encSecKey: string }> {
  const once = await aesCbcBase64(JSON.stringify(payload), PRESET_KEY);
  return {
    params: await aesCbcBase64(once, secretKey),
    encSecKey: rsaEncryptSecretKey(secretKey),
  };
}
