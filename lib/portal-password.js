const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");
const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
async function issue() {
  const password = randomBytes(18).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 32, options);
  return { password, hash: salt + ":" + key.toString("hex") };
}
async function matches(value, encoded) {
  if (
    typeof value !== "string" ||
    !/^[a-zA-Z0-9_-]{24}$/.test(value) ||
    !/^([0-9a-f]{32}):[0-9a-f]{64}$/.test(encoded)
  )
    return false;
  const [salt, hex] = encoded.split(":");
  return timingSafeEqual(
    await derive(value, salt, 32, options),
    Buffer.from(hex, "hex"),
  );
}
module.exports = { issue, matches };
