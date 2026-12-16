// 为本地便携版准备固定启动入口，并把兼容的签名更新暂存到它自己的更新目录。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  newer,
  packageName,
  stagePackage,
  unpack,
} from "../apps/desktop/upgrade";

export function refreshPortable(release: string, key: string) {
  const app = join(release, "app");
  if (!existsSync(join(app, "HuaPet.exe"))) return;
  const root = join(app, "resources", "app");
  const base = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const boot = readFileSync(join(root, "dist", "main.cjs"), "utf8");
  if (base.name !== "huapet" || !boot.includes(key))
    throw Error("便携版签名密钥不匹配，请核对 release/app。");
  const launcher = join(release, "启动花伴.cmd");
  const script = readFileSync("scripts/launch-portable.cmd", "utf8").replace(
    /\r?\n/g,
    "\r\n",
  );
  if (existsSync(launcher) && readFileSync(launcher, "utf8") !== script)
    throw Error("启动文件已修改，保留原文件，请核对 release/启动花伴.cmd。");
  const updates = join(root, "updates");
  const active = join(updates, packageName);
  let current: string = base.version;
  // 已解包的程序按版本缓存，同版本重复构建不能让缓存与签名包失配。
  if (existsSync(active)) {
    const saved = unpack(readFileSync(active), key);
    if (
      newer(saved.version, current) &&
      existsSync(join(updates, "v" + saved.version))
    )
      current = saved.version;
  }
  const pending = stagePackage(
    updates,
    readFileSync(join(release, "updates", packageName)),
    key,
    current,
  );
  if (!existsSync(launcher)) writeFileSync(launcher, script, { flag: "wx" });
  return pending ?? current;
}
