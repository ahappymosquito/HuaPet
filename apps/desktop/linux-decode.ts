// 每次仅处理一条来自 HuaPet 主进程的素材导入请求，复用桌面端的格式和尺寸限制。
import { Buffer } from "node:buffer";
import { bindStrip, importAtlas, importBackdrop } from "./import-art";
import { importFile } from "../../packages/petpack";

type Request =
  | { method: "importBackdrop"; args: [string] }
  | { method: "importFile"; args: [string, boolean] }
  | { method: "importAtlas"; args: [string] }
  | {
      method: "bindStrip";
      args: [
        Parameters<typeof bindStrip>[0],
        Parameters<typeof bindStrip>[1],
        string,
        number,
        number,
      ];
    };

process.once("message", async (request: Request) => {
  try {
    const result =
      request.method === "importBackdrop"
        ? await importBackdrop(Buffer.from(request.args[0], "base64"))
        : request.method === "importFile"
          ? await importFile(
              Buffer.from(request.args[0], "base64"),
              request.args[1],
            )
          : request.method === "importAtlas"
            ? await importAtlas(Buffer.from(request.args[0], "base64"))
            : await bindStrip(
                request.args[0],
                request.args[1],
                Buffer.from(request.args[2], "base64"),
                request.args[3],
                request.args[4],
              );
    process.send!({ result });
  } catch (err) {
    process.send!({
      error:
        err instanceof Error && /^[一-龥]/.test(err.message)
          ? err.message
          : "请检查图片格式和尺寸",
    });
  } finally {
    process.disconnect?.();
  }
});
