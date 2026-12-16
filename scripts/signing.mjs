// 本地构建用 Ed25519 签名，私钥只保存在当前开发用户的应用数据目录。
import {
  createPublicKey,
  generateKeyPairSync,
  sign,
  createHash,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { tsImport } from "tsx/esm/api";
const folder = join(process.env.LOCALAPPDATA, "HuaPet-Build");
const file = join(folder, "pajamas-signing.pem");
if (!existsSync(file)) {
  mkdirSync(folder, { recursive: true });
  const { privateKey } = generateKeyPairSync("ed25519");
  writeFileSync(file, privateKey.export({ type: "pkcs8", format: "pem" }), {
    mode: 0o600,
    flag: "wx",
  });
}
const privateKey = readFileSync(file);
export const publicKey = createPublicKey(privateKey)
  .export({ type: "spki", format: "pem" })
  .toString();
export async function signUpdate(version) {
  const { channel, bundleFiles, unpack, packageName } = await tsImport(
    "../apps/desktop/upgrade.ts",
    import.meta.url,
  );
  const files = Object.fromEntries(
    bundleFiles.map((name) => [
      name,
      readFileSync(join("dist", name)).toString("base64"),
    ]),
  );
  const payload = gzipSync(JSON.stringify({ channel, version, files }));
  const archive = Buffer.concat([sign(null, payload, privateKey), payload]);
  if (unpack(archive, publicKey).version !== version)
    throw Error("签名校验失败");
  const dir = join("release", "updates");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, packageName), archive);
  writeFileSync(
    join(dir, packageName + ".sha256"),
    createHash("sha256").update(archive).digest("hex") +
      "  " +
      packageName +
      "\n",
  );
}
