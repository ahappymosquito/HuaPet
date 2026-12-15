// 打包两个 Electron 进程、受限桥接和中转入口，生成同源托盘图标。
import { build } from "esbuild";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import sharp from "sharp";
import pngToIco from "png-to-ico";
import { animal } from "../packages/animals.ts";
await mkdir("dist", { recursive: true });
const common = { bundle: true, minify: true, legalComments: "eof" };
await Promise.all([
  build({
    ...common,
    entryPoints: ["apps/desktop/main.ts", "apps/desktop/preload.ts"],
    outdir: "dist",
    platform: "node",
    external: ["electron", "sharp", "koffi"],
    outExtension: { ".js": ".cjs" },
  }),
  build({
    ...common,
    entryPoints: ["apps/desktop/ui.tsx"],
    outfile: "dist/ui.js",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  }),
  build({
    ...common,
    entryPoints: [
      "apps/relay/start.ts",
      "apps/relay/enroll.ts",
      "apps/relay/backup.ts",
    ],
    outdir: "dist/relay",
    platform: "node",
    packages: "external",
    outExtension: { ".js": ".cjs" },
  }),
  copyFile("apps/desktop/index.html", "dist/index.html"),
  copyFile("apps/desktop/style.css", "dist/style.css"),
]);
await sharp(Buffer.from(animal(false, "wave", 1)))
  .png()
  .toFile("dist/icon.png");
await writeFile("dist/icon.ico", await pngToIco("dist/icon.png"));
