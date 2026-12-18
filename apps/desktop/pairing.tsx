// 用当前桌宠逐段演示四种 Codex 事件，展示接入进度、本机任务、最近回复和提醒偏好。
import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  CircleHelp,
  Settings2,
  ExternalLink,
  Play,
  Pause,
} from "lucide-react";
import { Stage } from "./canvas";
import { duration } from "./runtime";
import type { Bridge, Command, Snapshot } from "./model";
import {
  hookScenes,
  statusNames,
  type CodexState,
  type TaskDisplay,
} from "./tasks";

type Run = (command: Command, message?: string) => ReturnType<Bridge["run"]>;

export function HookDemo({ s, run }: { s: Snapshot; run: Run }) {
  const [step, select] = useState(
    s.intro && !s.prefs.reduced ? 0 : hookScenes.length,
  );
  const example = hookScenes[step];
  useEffect(() => {
    if (s.intro) void run({ op: "introSeen" });
  }, []);
  useEffect(() => {
    if (!example) return;
    const timer = setTimeout(
      () => select(step + 1),
      duration(example.scene.motion),
    );
    return () => clearTimeout(timer);
  }, [step]);
  const status = s.codex?.tasks[0]?.status;
  const slot =
    status === "waiting" || status === "input"
      ? "waiting"
      : status === "reply"
        ? "review"
        : "running";
  return (
    <div className="hook-demo" aria-label={s.pet.displayName + "的任务演示"}>
      <div className="hook-stage">
        <Stage
          state={s}
          preview={example?.scene.slot ?? slot}
          question={(example?.status ?? status) === "input"}
        />
      </div>
      {example ? (
        <button
          aria-label="跳过演示"
          title="跳过演示"
          onClick={() => select(hookScenes.length)}
        >
          <Pause /> {step + 1}/{hookScenes.length} ·{" "}
          {statusNames[example.status]}
        </button>
      ) : (
        <button onClick={() => select(0)}>
          <Play />
          预览任务提醒
        </button>
      )}
    </div>
  );
}

export function CodexSettings({
  state,
  run,
  s,
}: {
  state: CodexState;
  run: Run;
  s: Snapshot;
}) {
  const act = (task: Extract<Command, { op: "codex" }>["task"], key?: number) =>
    run({ op: "codex", task, key });
  const installed = !!state.installed;
  const ready = installed && state.listening && state.enabled;
  const verified = ready && !!state.last;
  const title = !installed
    ? "连接本机 Codex"
    : !state.enabled
      ? "联动已暂停"
      : !state.listening
        ? "本机通道未连接"
        : verified
          ? "Codex 已连接"
          : "等待首次任务";
  const tip = !installed
    ? "接入后，桌宠会提醒你回复和审批。任务只在本机显示。"
    : !state.enabled
      ? "已保留配置，恢复后继续接收任务提醒。"
      : !state.listening
        ? "请重新接入并检查本机通道。"
        : verified
          ? "桌宠正在接收这台电脑上的任务提醒。"
          : "在 Codex 审核花伴 Hook，再发一条新任务验证连接。";
  const helper =
    state.runtime === "exe"
      ? "HuaPetHook.exe"
      : installed || state.linux
        ? "huapet-codex-v1.cjs"
        : "huapet-codex-v1.cjs 或 HuaPetHook.exe";
  return (
    <section className="hook-settings">
      <div className="team-intro hook-overview">
        <HookDemo s={s} run={run} />
        <div>
          <h2 aria-live="polite">{title}</h2>
          <p>{tip}</p>
          {installed && state.last && (
            <small>最近收到事件 {new Date(state.last).toLocaleString()}</small>
          )}
          <div className="hook-actions">
            {!installed ? (
              <>
                <button className="primary" onClick={() => act("connect")}>
                  一键接入 Codex
                </button>
                <button onClick={() => act("project")}>仅接入指定项目</button>
              </>
            ) : !state.enabled ? (
              <button className="primary" onClick={() => act("enable")}>
                <Play />
                恢复联动
              </button>
            ) : !state.listening ? (
              <button className="primary" onClick={() => act("connect")}>
                重新接入并自检
              </button>
            ) : (
              <>
                <button className="primary" onClick={() => act("open")}>
                  <ExternalLink />
                  打开 Codex
                </button>
                <button onClick={() => act("disable")}>
                  <Pause />
                  暂停联动
                </button>
              </>
            )}
          </div>
          {!installed && <small>默认接入当前用户的全部项目。</small>}
        </div>
      </div>
      {state.note && (
        <p className="hook-note" role="status">
          {state.note}
        </p>
      )}
      {state.tasks.length > 0 && (
        <section>
          <h3>本机任务</h3>
          {state.tasks.map((t) => (
            <div className="row task-line" key={t.key}>
              <button onClick={() => act("open", t.key)}>
                任务 {t.key} · {statusNames[t.status]}
                <small>{new Date(t.at).toLocaleTimeString()}</small>
              </button>
              <button onClick={() => act("ignore", t.key)}>
                {t.status === "reply" ? "收起提醒" : "忽略本轮"}
              </button>
            </div>
          ))}
        </section>
      )}
      {!!state.recentReplies?.length && (
        <details className="fold team-devices">
          <summary>
            最近回复 <ChevronDown size={18} />
          </summary>
          <small>这里保留自动收起的回复。花伴无法同步 Codex 的已读状态。</small>
          {state.recentReplies.map((t) => (
            <div className="row task-line" key={t.key}>
              <button onClick={() => act("open", t.key)}>
                任务 {t.key}
                <small>{new Date(t.at).toLocaleString()}</small>
              </button>
              <button onClick={() => act("ignore", t.key)}>移出列表</button>
            </div>
          ))}
        </details>
      )}
      <details
        className="fold team-devices hook-help"
        key={String(verified) + String(ready)}
        open={!verified && ready}
      >
        <summary>
          <CircleHelp size={18} />
          如何审核 Hook 并验证连接？
          <ChevronDown size={18} />
        </summary>
        <ol>
          <li>
            <strong>在 HuaPet 接入</strong>
            <small>
              {installed
                ? "已登记。若需修复，请展开「接入管理与自检」。"
                : "点击「一键接入 Codex」，核对弹窗里的命令和位置，确认后自动自检。"}
              自检只验证本机通道。
            </small>
          </li>
          <li>
            <strong>去 Codex 审核</strong>
            <small>
              桌面端打开「设置 → Hooks」。使用终端时，在 Codex 对话中输入{" "}
              <code>/hooks</code> 并回车。
            </small>
          </li>
          <li>
            <strong>逐条核对，再选信任</strong>
            <small>
              找到标为待审核的 <code>{helper}</code>
              。只批准与接入弹窗一致的路径和命令。配置变化后需要重新审核。
            </small>
          </li>
          <li>
            <strong>发一条测试任务</strong>
            <small>
              保持 HuaPet 运行，在目标项目新开 Codex
              对话，发送「请回复收到」。返回这里查看最近收到事件的时间。项目级规则需在受信任的项目内使用。
            </small>
          </li>
        </ol>
        {!ready && <button onClick={() => act("open")}>打开 Codex</button>}
      </details>
      <label className="team-option">
        <span>
          <strong>桌宠任务提示</strong>
          <small>需要你回复时优先提醒。</small>
        </span>
        <select
          value={state.display ?? "status"}
          onChange={(e) =>
            run({ op: "codexDisplay", display: e.target.value as TaskDisplay })
          }
        >
          <option value="status">简短状态</option>
          <option value="count">仅数量</option>
          <option value="off">关闭提示</option>
        </select>
      </label>
      <label className="team-option">
        <span>
          <strong>手动审批提醒</strong>
          <small>
            使用「帮我审批」时请关闭。开启会提醒未注明审核人的请求。
          </small>
        </span>
        <input
          type="checkbox"
          checked={!!state.manualApprovals}
          onChange={(e) =>
            run({ op: "codexManualApprovals", enabled: e.target.checked })
          }
        />
      </label>
      <details className="fold team-devices">
        <summary>
          <Settings2 size={16} /> 接入管理与自检
          <ChevronDown size={18} />
        </summary>
        <small>
          {!installed
            ? state.linux
              ? "优先使用 Node.js 24 或更高版本，否则复用 HuaPet 内置运行时。"
              : "优先使用 Node.js 24 或更高版本，否则使用随包 EXE，无需重复安装。"
            : state.runtime === "exe"
              ? "随包 EXE · 无需 Node.js"
              : state.runtime === "electron"
                ? "复用 HuaPet 内置运行时"
                : "复用本机 Node.js"}
        </small>
        {state.installed && <small>配置位置 · {state.installed}</small>}
        <div className="line">
          {ready && <button onClick={() => act("probe")}>本机自检</button>}
          {installed && (
            <>
              {(!state.enabled || state.listening) && (
                <button onClick={() => act("connect")}>重新接入并自检</button>
              )}
              <button
                className="danger"
                onClick={() =>
                  confirm("移除 HuaPet 注册的 Hook 并关闭接收？") &&
                  act("remove")
                }
              >
                移除花伴 Hook
              </button>
            </>
          )}
        </div>
      </details>
    </section>
  );
}
