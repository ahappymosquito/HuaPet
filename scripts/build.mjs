// 打包两个 Electron 进程、受限桥接和中转入口，生成睡衣主题图标与小窝背景。
import { readFileSync } from "node:fs";
import { publicKey, signUpdate } from "./signing.mjs";
const version = JSON.parse(readFileSync("package.json")).version;
import { build } from "esbuild";
import { mkdir, writeFile, copyFile, cp } from "node:fs/promises";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import pngToIco from "png-to-ico";
import { tsImport } from "tsx/esm/api";
const { costume } = await tsImport("./costume.ts", import.meta.url);
const { drawCompanion, dress } = await tsImport(
  "../apps/desktop/companion.ts",
  import.meta.url,
);
const { room } = await tsImport("../apps/desktop/room.ts", import.meta.url);
await mkdir("dist", { recursive: true });
const common = { bundle: true, minify: true, legalComments: "eof" };
await Promise.all([
  build({
    ...common,
    entryPoints: {
      main: "apps/desktop/boot.ts",
      program: "apps/desktop/main.ts",
      preload: "apps/desktop/preload.ts",
    },
    define: {
      UPDATE_KEY: JSON.stringify(publicKey),
      DESKTOP_VERSION: JSON.stringify(version),
    },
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
const texture = await costume();
dress(texture);
await copyFile("apps/desktop/art/frames.png", "dist/costume.png");
const icon = createCanvas(256, 256);
drawCompanion(icon.getContext("2d"), "citrus", "wave", 0, 0, 1, 9);
const home = createCanvas(1440, 520);
room(home.getContext("2d"), 1440, 520, true);
await writeFile("dist/room.png", home.toBuffer("image/png"));
await writeFile("dist/icon.png", icon.toBuffer("image/png"));
await writeFile("dist/icon.ico", await pngToIco("dist/icon.png"));
await signUpdate(version);
