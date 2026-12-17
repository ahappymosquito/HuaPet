// 用本轮显式文件表生成 SHA256SUMS，续传时只读复核同一套本地产物。
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Asset = { name: string; size: number; digest: string };
function describe(dir: string, name: string): Asset {
  const data = readFileSync(join(dir, name));
  if (!data.length) throw Error("空文件 " + name);
  return {
    name,
    size: data.length,
    digest: "sha256:" + createHash("sha256").update(data).digest("hex"),
  };
}
export function collect(dir: string, names: string[], resume: boolean) {
  const records = names
    .filter((name) => name !== "SHA256SUMS")
    .map((name) => describe(dir, name));
  const sums = records
    .map(({ name, digest }) => {
      const row = digest.slice(7) + "  " + name + "\n";
      if (readFileSync(join(dir, name + ".sha256"), "utf8") !== row)
        throw Error("文件摘要不匹配 " + name);
      return row;
    })
    .join("");
  const file = join(dir, "SHA256SUMS");
  if (resume) {
    if (readFileSync(file, "utf8") !== sums) throw Error("附件清单已变化");
  } else writeFileSync(file, sums);
  return [...records, describe(dir, "SHA256SUMS")];
}
