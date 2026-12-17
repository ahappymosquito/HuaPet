// 侧栏和设置页共用同一更新操作，空闲且无新版时不占用侧栏空间。
import React from "react";
import { Download, RotateCw } from "lucide-react";
import type { Command, UpdateInfo } from "./model";

export function UpdateButton({
  status,
  run,
  compact = false,
}: {
  status?: UpdateInfo;
  run: (cmd: Command) => unknown;
  compact?: boolean;
}) {
  const version = status?.pending || status?.available;
  if (!status || !version) return null;
  const { pending, progress, checking } = status;
  const busy = progress !== undefined || checking;
  const title =
    progress !== undefined
      ? progress === 100
        ? "正在验签"
        : "正在下载 " + progress + "%"
      : pending
        ? "重启并启用 v" + version
        : "下载 v" + version + " 并自动重启 HuaPet";
  return (
    <button
      className={compact ? "update-icon" : "primary"}
      aria-label={title}
      title={title}
      disabled={busy}
      onClick={() =>
        run({ op: "upgrade", task: pending ? "restart" : "install" })
      }
    >
      {progress !== undefined ? (
        <strong>{progress === 100 ? "验签" : progress + "%"}</strong>
      ) : pending ? (
        <RotateCw aria-hidden />
      ) : (
        <Download aria-hidden />
      )}
      {!compact && progress === undefined && title}
    </button>
  );
}
