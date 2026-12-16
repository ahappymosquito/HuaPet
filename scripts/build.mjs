// 打包两个 Electron 进程、受限桥接和中转入口，生成同源托盘图标。
import { build } from "esbuild";
import { mkdir, writeFile, copyFile, cp } from "node:fs/promises";
import { createCanvas, Path2D } from "@napi-rs/canvas";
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
      "apps/relay/setup.ts",
    ],
    outdir: "dist/relay",
    platform: "node",
    packages: "external",
    outExtension: { ".js": ".cjs" },
  }),
  cp("apps/relay/public", "dist/relay/public", { recursive: true }),
  copyFile("apps/desktop/index.html", "dist/index.html"),
  copyFile("apps/desktop/style.css", "dist/style.css"),
]);
Object.assign(globalThis, { Path2D });
const icon = createCanvas(256, 256);
animal(icon.getContext("2d"), false, "wave", 1);
await writeFile("dist/icon.png", icon.toBuffer("image/png"));
await writeFile("dist/icon.ico", await pngToIco("dist/icon.png"));
