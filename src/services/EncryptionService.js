import crypto from "crypto";

const algorithm = "aes-256-cbc";

const secret = crypto
  .createHash("sha256")
  .update(process.env.TOKEN_ENCRYPTION_SECRET)
  .digest();

export const encrypt = (text) => {
  const iv = crypto.randomBytes(16);

  const cipher = crypto.createCipheriv(
    algorithm,
    secret,
    iv
  );

  let encrypted = cipher.update(text);

  encrypted = Buffer.concat([
    encrypted,
    cipher.final(),
  ]);

  return `${iv.toString("hex")}:${encrypted.toString(
    "hex"
  )}`;
};

export const decrypt = (hash) => {
  const [ivHex, encryptedHex] = hash.split(":");

  const decipher = crypto.createDecipheriv(
    algorithm,
    secret,
    Buffer.from(ivHex, "hex")
  );

  let decrypted = decipher.update(
    Buffer.from(encryptedHex, "hex")
  );

  decrypted = Buffer.concat([
    decrypted,
    decipher.final(),
  ]);

  return decrypted.toString();
};