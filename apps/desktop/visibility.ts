// 检测 Windows 忙碌与全屏状态，恢复被系统收起的桌宠并保持无焦点置顶。
import type { BrowserWindow } from "electron";
import koffi from "koffi";

export function hidesStage(state: number, foregroundFullScreen: () => boolean) {
  // 锁屏、独占全屏、演示模式直接避让。忙碌和商店应用还需核对前台。
  return (
    state === 1 ||
    state === 3 ||
    state === 4 ||
    ((state === 2 || state === 7) && foregroundFullScreen())
  );
}

export function coversDisplay(
  name: string,
  client: Int32Array,
  origin: Int32Array,
  monitor: Int32Array,
) {
  if (
    ["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"].includes(
      name,
    )
  )
    return false;
  const [x, y] = origin;
  const [, left, top, right, bottom] = monitor;
  return (
    x <= left && y <= top && x + client[2] >= right && y + client[3] >= bottom
  );
}

function windows() {
  const query = koffi
    .load("shell32.dll")
    .func("long __stdcall SHQueryUserNotificationState(_Out_ int *state)");
  const user = koffi.load("user32.dll");
  const foreground = user.func("void * __stdcall GetForegroundWindow()");
  const className = user.func(
    "int __stdcall GetClassNameW(void *, void *, int)",
  );
  const clientRect = user.func("int __stdcall GetClientRect(void *, void *)");
  const toScreen = user.func("int __stdcall ClientToScreen(void *, void *)");
  const monitorFor = user.func(
    "void * __stdcall MonitorFromWindow(void *, uint)",
  );
  const monitorInfo = user.func(
    "int __stdcall GetMonitorInfoW(void *, void *)",
  );
  function fullScreen() {
    const hwnd = foreground();
    if (!hwnd) return false;
    const name = Buffer.alloc(512);
    const length = className(hwnd, name, name.length / 2);
    const monitor = monitorFor(hwnd, 0);
    if (!length || !monitor) return false;
    // RECT、POINT 和 MONITORINFO 均用 Win32 的 32 位屏幕坐标，避免混用 DIP。
    const rect = new Int32Array(4),
      origin = new Int32Array(2);
    const info = new Int32Array(10);
    info[0] = info.byteLength;
    if (
      !clientRect(hwnd, rect) ||
      !toScreen(hwnd, origin) ||
      !monitorInfo(monitor, info)
    )
      return false;
    return coversDisplay(
      name.toString("utf16le", 0, length * 2),
      rect,
      origin,
      info,
    );
  }
  return {
    state() {
      const out = [0];
      return query(out) === 0 ? out[0] : 0;
    },
    fullScreen,
  };
}

const system = process.platform === "win32" ? windows() : undefined;
export function avoidFullScreen() {
  return !!system && hidesStage(system.state(), system.fullScreen);
}
export function notificationsBusy() {
  return !!system && [1, 2, 3, 4, 7].includes(system.state());
}

export function ensureVisible(
  stage: Pick<
    BrowserWindow,
    "isMinimized" | "restore" | "isVisible" | "showInactive"
  >,
  force: boolean,
) {
  if (stage.isMinimized()) stage.restore();
  if (force || !stage.isVisible()) stage.showInactive();
}

export function keepOnTop(
  stage: Pick<BrowserWindow, "isAlwaysOnTop" | "setAlwaysOnTop" | "moveTop">,
  menu: boolean,
) {
  if (menu) return;
  if (!stage.isAlwaysOnTop()) stage.setAlwaysOnTop(true, "screen-saver");
  stage.moveTop();
}
