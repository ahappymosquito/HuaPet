// Linux 发行包用独立 Node 进程解码桌宠和舞台背景，避免 Electron 的 GLib 与 Sharp 冲突。
import { fork } from "node:child_process";
import { join } from "node:path";
import type { LocalPet } from "./artwork";

function decode<T = LocalPet>(
  method: "importAtlas" | "bindStrip" | "importFile" | "importBackdrop",
  args: unknown[],
) {
  return new Promise<T>((resolve, reject) => {
    const proc = fork(join(__dirname, "decode.cjs"), [], {
      // 解码脚本随更新包加载，Node 可执行文件仍在安装目录。
      execPath: join(process.resourcesPath, "app", "dist", "node"),
      execArgv: [],
      serialization: "json",
      timeout: 30000,
    });
    const failed = () => reject(Error("图片解码失败或超时，请检查素材。"));
    proc.on("error", failed);
    proc.once("exit", failed);
    proc.once("message", (reply: { result?: T; error?: string }) => {
      if (reply.result) resolve(reply.result);
      else reject(Error(reply.error || "无法导入素材"));
    });
    // 两个运行时的 V8 序列化版本可能不同，只在本机 IPC 传 JSON。
    proc.send({
      method,
      args: args.map((arg) =>
        Buffer.isBuffer(arg) ? arg.toString("base64") : arg,
      ),
    });
  });
}
export const importBackdrop = (data: Buffer) =>
  decode<string>("importBackdrop", [data]);
export const importAtlas = (
  ...args: Parameters<typeof import("./import-art").importAtlas>
) => decode("importAtlas", args);
export const bindStrip = (
  ...args: Parameters<typeof import("./import-art").bindStrip>
) => decode("bindStrip", args);
export const importFile = (
  ...args: Parameters<typeof import("../../packages/petpack").importFile>
) => decode("importFile", args);
