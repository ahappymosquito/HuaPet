// 分平台签署应用更新，Ed25519 私钥只保存在当前构建用户的应用数据目录。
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
import { homedir } from "node:os";
const folder = join(
  process.env.LOCALAPPDATA ||
    process.env.XDG_CONFIG_HOME ||
    join(homedir(), ".config"),
  "HuaPet-Build",
);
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
export async function signUpdate(
  version,
  platform = "win32",
  source = "dist",
  dir = join("release", "updates"),
) {
  const { windowsTarget, linuxTarget, unpack } = await tsImport(
    "../apps/desktop/upgrade.ts",
    import.meta.url,
  );
  const target = platform === "linux" ? linuxTarget : windowsTarget;
  const { channel, files: bundleFiles, packageName } = target;
  const files = Object.fromEntries(
    bundleFiles.map((name) => [
      name,
      readFileSync(join(source, name)).toString("base64"),
    ]),
  );
  const payload = gzipSync(JSON.stringify({ channel, version, files }));
  const archive = Buffer.concat([sign(null, payload, privateKey), payload]);
  if (unpack(archive, publicKey, target).version !== version)
    throw Error("签名校验失败");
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
