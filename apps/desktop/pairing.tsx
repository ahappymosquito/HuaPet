// 配对页的首次经典噜噜演示、Codex 连接状态、人工审批提醒和审核帮助，装扮页复用试穿控件。
import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  CircleHelp,
  CircleCheck,
  Plug,
} from "lucide-react";
import { builtin } from "../../packages/protocol";
import { outfits, wardrobe, type Outfit } from "./artwork";
import { Portrait, Stage } from "./canvas";
import type { Bridge, Command, Snapshot } from "./model";
import {
  hookScenes,
  statusNames,
  type CodexState,
  type TaskDisplay,
} from "./tasks";

type Run = (command: Command, message?: string) => ReturnType<Bridge["run"]>;

export function OutfitPicker({
  value,
  choose,
}: {
  value: Outfit;
  choose: (id: Outfit) => void;
}) {
  return (
    <div className="outfit-picker" role="group" aria-label="噜噜的内裤">
      {outfits.map((id) => (
        <button
          key={id}
          type="button"
          data-outfit={id}
          aria-label={wardrobe[id].title}
          aria-pressed={value === id}
          onClick={() => choose(id)}
        >
          <Portrait p={{ ...builtin("citrus"), outfit: id }} />
          <span>
            {wardrobe[id].title}
            <small>{wardrobe[id].trait}</small>
          </span>
          {value === id && <Check aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export function HookDemo({ s, run }: { s: Snapshot; run: Run }) {
  const [step, select] = useState(s.intro ? 0 : hookScenes.length);
  const example = hookScenes[step];
  useEffect(() => {
    if (s.intro) void run({ op: "introSeen" });
  }, []);
  useEffect(() => {
    if (!example) return;
    const timer = setTimeout(() => select(step + 1), 3000);
    return () => clearTimeout(timer);
  }, [step]);
  if (!example) return null;
  return (
    <section className="hook-demo" aria-label="经典噜噜演示">
      <div className="hook-stage">
        <Stage
          state={{ ...s, pet: { ...builtin("citrus"), outfit: "orange" } }}
          preview={example.scene.slot}
        />
      </div>
      <div>
        <small>
          初次见面 · {step + 1} / {hookScenes.length}
        </small>
        <h2 aria-live="polite">{statusNames[example.status]}</h2>
        <p>{example.detail}</p>
        <div className="demo-progress">
          {hookScenes.map(({ status }, i) => (
            <span
              key={status}
              title={statusNames[status]}
              data-active={i <= step}
            />
          ))}
        </div>
        <button onClick={() => select(hookScenes.length)}>跳过演示</button>
      </div>
    </section>
  );
}

export function CodexSettings({ state, run }: { state: CodexState; run: Run }) {
  const act = (task: Extract<Command, { op: "codex" }>["task"], key?: number) =>
    run({ op: "codex", task, key });
  const installed = !!state.installed;
  const ready = installed && state.listening && state.enabled;
  const verified = ready && !!state.last;
  const action = installed ? "重新接入并自检" : "一键接入 Codex";
  const helper =
    state.runtime === "exe"
      ? "HuaPetHook.exe"
      : installed || state.linux
        ? "huapet-codex-v1.cjs"
        : "huapet-codex-v1.cjs 或 HuaPetHook.exe";
  return (
    <section className="hook-settings">
      <div className="row hook-overview">
        <div>
          <h2>
            {verified ? <CircleCheck /> : <Plug />}
            {verified
              ? "已收到 Codex 事件"
              : ready
                ? "正在监听"
                : installed
                  ? "已暂停接收"
                  : "连接本机 Codex"}
          </h2>
          <small aria-live="polite">
            {state.last
              ? "最近收到事件 " + new Date(state.last).toLocaleString()
              : "尚未收到真实事件"}
          </small>
        </div>
        {!installed ? (
          <button className="primary" onClick={() => act("connect")}>
            {action}
          </button>
        ) : (
          <label className="line">
            跟随 Codex
            <input
              type="checkbox"
              checked={state.enabled}
              onChange={() => act(state.enabled ? "disable" : "enable")}
            />
          </label>
        )}
      </div>
      <p>
        两个人可以各自在工作电脑上接入。任务和审批只在本机提醒，对方只能看到你手动设置的状态。
      </p>
      {!installed && (
        <div className="line">
          <small>默认适用于当前用户的所有项目。</small>
          <button onClick={() => act("project")}>仅接入指定项目</button>
        </div>
      )}
      {state.note && (
        <p className="hook-note" role="status">
          {state.note}
        </p>
      )}
      <details
        className="fold help"
        key={String(verified) + String(ready)}
        open={!verified && ready}
      >
        <summary>
          <CircleHelp size={18} />
          如何在 Codex 批准 Hook？
          <ChevronDown size={18} />
        </summary>
        <ol>
          <li>
            <strong>在 HuaPet 接入</strong>
            <small>
              {installed
                ? "已登记。需要修复时，展开「接入方式与自检」重新接入。"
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
              对话，发送「请回复收到」。回来看「最近收到事件」的时间。项目级规则需在受信任的项目内使用。
            </small>
          </li>
        </ol>
        <button onClick={() => act("open")}>打开 Codex</button>
      </details>
      <label className="row">
        <span>
          桌宠任务提示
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
      <label className="row">
        <span>
          手动审批提醒
          <small>
            使用「帮我审批」时保持关闭。若由你手动审批，开启后也会提醒未注明审核人的请求。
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
      {state.tasks.length > 0 && (
        <section>
          <h3>本机任务</h3>
          {state.tasks.map((t) => (
            <div className="row task-line" key={t.key}>
              <button onClick={() => act("open", t.key)}>
                任务 {t.key} · {statusNames[t.status]}
                <small>{new Date(t.at).toLocaleTimeString()}</small>
              </button>
              <button onClick={() => act("ignore", t.key)}>忽略本轮</button>
            </div>
          ))}
        </section>
      )}
      <details className="fold" open={!!state.note && !verified && installed}>
        <summary>
          接入方式与自检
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
          <button disabled={!ready} onClick={() => act("probe")}>
            本机自检
          </button>
          {installed && (
            <>
              <button onClick={() => act("connect")}>{action}</button>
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
