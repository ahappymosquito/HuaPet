// 构建桌面程序、桌面互动图集、待机和任务短片、独立 Hook 与图集，完整构建同时打包中转并更新本机便携版。
import "./build-hook.mjs";
import { readFileSync } from "node:fs";
const signing = process.platform === "win32" ? await import("./signing.mjs") : undefined;
const publicKey = signing?.publicKey ?? "";
const version = JSON.parse(readFileSync("package.json")).version;
const desktopOnly = process.argv.includes("--desktop");
const includeRelay = !desktopOnly || process.argv.includes("--with-relay");
import { build } from "esbuild";
import { mkdir, writeFile, copyFile, cp } from "node:fs/promises";
import { createCanvas, Path2D } from "@napi-rs/canvas";
import pngToIco from "png-to-ico";
import sharp from "sharp";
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
      // 嵌入已签名清单中的 program.cjs，兼容旧启动器的固定文件表。
      HOOK_EXE: JSON.stringify(
        process.platform === "win32"
          ? readFileSync("dist/HuaPetHook.exe").toString("base64")
          : "",
      ),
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
    define: {
      "process.env.NODE_ENV": '"production"',
      // 复用签名更新包的 ui.js，旧启动器也能验证并载入短片。
      PLAY_SHEET: JSON.stringify(
        "data:image/webp;base64," + readFileSync("apps/desktop/art/play.webp").toString("base64"),
      ),
      BERRY_MOVIES: JSON.stringify(
        Object.fromEntries(
          ["idle", "running", "input", "waiting", "review"].map((key) => [
            key,
            "data:video/webm;base64," +
              readFileSync(`apps/desktop/art/berry-${key}.webm`).toString("base64"),
          ]),
        ),
      ),
    },
  }),
  includeRelay &&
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
  includeRelay &&
    cp("apps/relay/public", "dist/relay/public", { recursive: true }),
  copyFile("apps/desktop/index.html", "dist/index.html"),
  // 将选角布景嵌入样式，兼容既有签名更新包的固定文件清单。
  build({
    ...common,
    entryPoints: ["apps/desktop/style.css"],
    outfile: "dist/style.css",
    loader: { ".webp": "dataurl" },
    external: ["./room.png"],
  }),
]);
Object.assign(globalThis, { Path2D });
const texture = await costume();
dress(texture);
// 直接编码画布的预乘 RGBA，避免重复编解码或重新量化原画的调色板。
await sharp(texture.data(), {
  raw: {
    width: texture.width,
    height: texture.height,
    channels: 4,
    premultiplied: true,
  },
})
  .png({ compressionLevel: 9 })
  .toFile("dist/costume.png");
const icon = createCanvas(256, 256);
drawCompanion(icon.getContext("2d"), "citrus", "wave", 0, 0, 1, 9);
const home = createCanvas(1440, 520);
room(home.getContext("2d"), 1440, 520, true);
await writeFile("dist/room.png", home.toBuffer("image/png"));
await writeFile("dist/icon.png", icon.toBuffer("image/png"));
await writeFile("dist/icon.ico", await pngToIco("dist/icon.png"));
if (!desktopOnly && signing) {
  await signing.signUpdate(version);
  const { refreshPortable } = await tsImport("./portable.ts", import.meta.url);
  const ready = refreshPortable("release", publicKey);
  if (ready)
    console.log("本地便携版 " + ready + " 已就绪，双击 release/启动花伴.cmd");
}
