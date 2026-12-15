// 只将桌面产物与所需运行时模块放入 Windows x64 便携包。
import { MakerZIP } from "@electron-forge/maker-zip";
export default {
  packagerConfig: {
    icon: "dist/icon",
    asar: false,
    ignore: (path) =>
      !!path &&
      (!/^\/(?:package\.json$|dist(?:\/|$)|node_modules(?:\/|$))/.test(path) ||
        path.startsWith("/dist/relay")),
    ...(process.env.HUAPET_ELECTRON_ZIP
      ? { electronZipDir: process.env.HUAPET_ELECTRON_ZIP }
      : {}),
  },
  makers: [new MakerZIP({}, ["win32"])],
};
