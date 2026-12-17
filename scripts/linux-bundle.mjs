// 为 Linux 完整包和签名更新共用同一套主进程、解码器及前端资源构建逻辑。
import { copyFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { tsImport } from "tsx/esm/api";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { publicKey } from "./signing.mjs";
export async function linuxBundle(target, version) {
  mkdirSync(target, { recursive: true });
  const { bundleFiles } = await tsImport(
    "../apps/desktop/upgrade.ts",
    import.meta.url,
  );
  const files = ["main.cjs", ...bundleFiles];
  for (const f of files) copyFileSync(join("dist", f), join(target, f));
  // 仅替换 Linux 主进程的导入入口，图像原生库只在独立的 Node 中加载。

  const common = {
    bundle: true,
    minify: true,
    platform: "node",
    format: "cjs",
    external: ["electron", "sharp", "koffi"],
  };
  const define = {
    DESKTOP_VERSION: JSON.stringify(version),
    UPDATE_KEY: JSON.stringify(publicKey),
    HOOK_EXE: '""',
  };
  await build({
    ...common,
    entryPoints: ["apps/desktop/boot.ts"],
    outfile: join(target, "main.cjs"),
    define,
  });
  await build({
    ...common,
    entryPoints: ["apps/desktop/linux-decode.ts"],
    outfile: join(target, "decode.cjs"),
  });
  const result = await build({
    ...common,
    entryPoints: ["apps/desktop/main.ts"],
    outfile: join(target, "program.cjs"),
    define,
    metafile: true,
    plugins: [
      {
        name: "linux-art",
        setup(builder) {
          builder.onResolve({ filter: /\/(import-art|petpack)$/ }, (args) => {
            if (args.importer.endsWith("main.ts"))
              return { path: resolve("apps/desktop/linux-art.ts") };
          });
        },
      },
    ],
  });
  assert(
    !Object.values(result.metafile.outputs).some((out) =>
      out.imports.some((i) => i.path === "sharp"),
    ),
  );
  return files;
}
