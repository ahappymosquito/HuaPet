// 在 Windows 上优先还原并聚焦现有 Codex 主窗口，冷启动只传应用标识。
import { spawn } from "node:child_process";
import { join } from "node:path";
import koffi from "koffi";

const appId = "OpenAI.Codex_2p2nqsd0c76g0!App";

function windows() {
  const user = koffi.load("user32.dll");
  const kernel = koffi.load("kernel32.dll");
  const top = user.func("void * __stdcall GetTopWindow(void *)");
  const next = user.func("void * __stdcall GetWindow(void *, uint)");
  const visible = user.func("int __stdcall IsWindowVisible(void *)");
  const style = user.func("long __stdcall GetWindowLongW(void *, int)");
  const owner = user.func(
    "uint __stdcall GetWindowThreadProcessId(void *, _Out_ uint *)",
  );
  const open = kernel.func("void * __stdcall OpenProcess(uint, int, uint)");
  const close = kernel.func("int __stdcall CloseHandle(void *)");
  const identity = kernel.func(
    "long __stdcall GetApplicationUserModelId(void *, void *, void *)",
  );
  const minimized = user.func("int __stdcall IsIconic(void *)");
  const show = user.func("int __stdcall ShowWindowAsync(void *, int)");
  const focus = user.func("int __stdcall SetForegroundWindow(void *)");
  return () => {
    // 按前后顺序找窗口。跳过工具窗口和不接收焦点的悬浮窗，限制窗口变化时的遍历次数。
    let hwnd = top(null);
    for (let i = 0; hwnd && i < 1024; i++, hwnd = next(hwnd, 2)) {
      if (!visible(hwnd) || style(hwnd, -20) & (0x80 | 0x08000000)) continue;
      const pid = [0];
      if (!owner(hwnd, pid)) continue;
      const handle = open(0x1000, 0, pid[0]);
      if (!handle) continue;
      try {
        const name = Buffer.alloc(512);
        const length = new Uint32Array([name.length / 2]);
        if (
          identity(handle, length, name) !== 0 ||
          name.toString("utf16le", 0, (length[0] - 1) * 2) !== appId
        )
          continue;
      } finally {
        close(handle);
      }
      if (minimized(hwnd)) show(hwnd, 9);
      return !!focus(hwnd);
    }
    return false;
  };
}

function launch(target: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      join(process.env.SystemRoot || "C:\\Windows", "explorer.exe"),
      [target],
      { windowsHide: true, stdio: "ignore" },
    );
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

const focusExisting = process.platform === "win32" ? windows() : undefined;

export async function activateCodex(focus = focusExisting, start = launch) {
  if (!focus?.()) await start("shell:AppsFolder\\" + appId);
}
