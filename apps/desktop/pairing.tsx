// 配对页的本机试穿、Hook 演示、一键接入与桌宠提示设置。演示仅驱动页内画布。
import React, { useEffect, useState } from "react";
import { Check, Play, Square } from "lucide-react";
import { builtin } from "../../packages/protocol";
import { outfits, wardrobe, currentOutfit, type Outfit } from "./artwork";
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
  const isLulu = s.pet.skin === "citrus";
  const saved = currentOutfit(s.pet.outfit);
  const [outfit, choose] = useState(saved);
  const [step, select] = useState(-1);
  const [playing, play] = useState(false);
  const example = hookScenes[step];
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (step + 1 < hookScenes.length) select(step + 1);
      else {
        play(false);
        select(-1);
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [playing, step]);

  return (
    <section className="hook-demo" aria-label="噜噜试穿和 Codex Hook 演示">
      <div className="hook-stage">
        <Stage
          state={{ ...s, pet: { ...builtin("citrus"), outfit } }}
          preview={example?.scene.slot ?? "idle"}
        />
        <span aria-live="polite">
          {example ? statusNames[example.status] : "等待任务"}
        </span>
      </div>
      <div className="hook-wardrobe">
        <div className="line">
          <h2>给噜噜换条内裤</h2>
          {isLulu && (
            <button
              className="apply-outfit"
              disabled={saved === outfit}
              onClick={() =>
                run({ op: "outfit", outfit }, "已更新桌面噜噜的装扮")
              }
            >
              {saved === outfit ? "当前装扮" : "应用到桌面"}
            </button>
          )}
        </div>
        <OutfitPicker value={outfit} choose={choose} />
        <small>
          {isLulu
            ? s.pet.bindings || s.pet.atlas
              ? "这里展示内置原画，桌面优先使用自定义动作。"
              : wardrobe[outfit].detail + "。"
            : "仅试穿。要应用到桌面，请先在「装扮」选用并保存噜噜。"}
        </small>
      </div>
      <div className="hook-playback">
        <div className="line" role="group" aria-label="模拟 Codex 任务">
          <button
            className="primary"
            onClick={() => {
              select(playing ? -1 : 0);
              play(!playing);
            }}
          >
            {playing ? <Square /> : <Play />}
            {playing ? "停止演示" : "演示 Hook"}
          </button>
          {hookScenes.map(({ status }, i) => (
            <button
              key={status}
              aria-pressed={step === i}
              onClick={() => {
                play(false);
                select(step === i && !playing ? -1 : i);
              }}
            >
              {statusNames[status]}
            </button>
          ))}
        </div>
        <small>
          {example
            ? "模拟 " + example.event + " · " + example.detail
            : "12 秒本机模拟，可单独点选状态。无需安装，也不会发送任务。"}
          {s.prefs.reduced && " 已开启减少动态效果，仅展示静态姿势和状态。"}
        </small>
      </div>
    </section>
  );
}

export function CodexSettings({ state, run }: { state: CodexState; run: Run }) {
  const act = (task: Extract<Command, { op: "codex" }>["task"], key?: number) =>
    run({ op: "codex", task, key });
  return (
    <section className="updating hook-settings">
      <div className="line">
        <h2>Codex Hook</h2>
        <button className="primary" onClick={() => act("connect")}>
          {state.installed ? "重新接入并自检" : "一键接入 Codex"}
        </button>
      </div>
      <p>只在本机接收任务状态，无需好友配对。聊天内容不会转发给花伴。</p>
      <label className="line">
        桌宠任务提示
        <select
          value={state.display ?? "status"}
          onChange={(event) =>
            run({
              op: "codexDisplay",
              display: event.target.value as TaskDisplay,
            })
          }
        >
          <option value="status">简短状态</option>
          <option value="count">仅数量</option>
          <option value="off">关闭提示</option>
        </select>
      </label>
      <small>
        联动时单击唤起
        Codex，右键可选任务。收到审批或提问事件时，优先提示「请确认审批」或「等你回复」。
      </small>
      <ol>
        <li>
          <h3>{state.installed ? "本机接入方式" : "接入当前用户"}</h3>
          {state.installed ? (
            <small>
              {state.runtime === "exe"
                ? "随包 EXE · 无需 Node.js"
                : "复用本机 Node.js"}
              <br />
              已登记到 {state.installed}
            </small>
          ) : (
            <>
              <small>
                一键接入适用于当前用户的所有项目。优先复用 Node.js 24
                及以上版本，否则使用随包 EXE。确认后自动自检，不安装 Node.js。
              </small>
              <div className="line">
                <button onClick={() => act("project")}>仅接入指定项目</button>
              </div>
            </>
          )}
          {(state.installed || state.enabled) && (
            <label className="line">
              <input
                type="checkbox"
                checked={state.enabled}
                onChange={() => act(state.enabled ? "disable" : "enable")}
              />
              跟随 Codex · {state.listening ? "正在监听" : "已关闭"}
            </label>
          )}
        </li>
        <li>
          <h3>在 Codex 中审核</h3>
          <small>
            打开 Codex「设置 → Hooks」，或在目标项目的 Codex CLI 输入{" "}
            <code>/hooks</code>。核对并信任花伴的{" "}
            <code>
              {state.runtime === "exe"
                ? "HuaPetHook.exe"
                : state.installed
                  ? "huapet-codex-v1.cjs"
                  : "huapet-codex-v1.cjs 或 HuaPetHook.exe"}
            </code>{" "}
            命令。配置改变后需重新审核。
          </small>
        </li>
        <li>
          <h3>验证接收</h3>
          <small>
            自检只验证本机通道。保持花伴运行，在目标项目新开对话，提交「请回复收到」，再看下方事件时间。
          </small>
          <div className="line">
            <button
              disabled={!state.installed || !state.listening}
              onClick={() => act("probe")}
            >
              本机自检
            </button>
            <small aria-live="polite">
              {state.last
                ? "最近收到事件 " + new Date(state.last).toLocaleString()
                : "尚未收到真实事件"}
            </small>
          </div>
        </li>
      </ol>
      {state.note && <p role="status">{state.note}</p>}
      {state.tasks.map((t) => (
        <div className="line" key={t.key}>
          <button onClick={() => act("open", t.key)}>
            任务 {t.key} · {statusNames[t.status]} ·{" "}
            {new Date(t.at).toLocaleTimeString()}
          </button>
          <button onClick={() => act("ignore", t.key)}>忽略本轮</button>
        </div>
      ))}
      <div className="line">
        <button onClick={() => act("open")}>打开 Codex</button>
        {state.installed && (
          <button
            className="danger"
            onClick={() =>
              confirm("移除花伴注册的 Hook 并关闭接收？") && act("remove")
            }
          >
            移除花伴 Hook
          </button>
        )}
      </div>
    </section>
  );
}
