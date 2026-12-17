// 根据设备接入、配对与实时连接状态显示下一步，管理位置授权、接待偏好和连接信息。
import React, { useState } from "react";
import { ArrowRight, ChevronDown, Copy, Mail, Settings2 } from "lucide-react";
import {
  code,
  defaultServer,
  type Door,
  type OutingState,
} from "../../packages/protocol";
import { together } from "./attention";
import { modes } from "./journey";
import type { Bridge, Command, Snapshot } from "./model";
import { peerStatus } from "./personal";
import { Teammates } from "./teammates";

type Props = {
  s: Snapshot;
  run: (cmd: Command, message?: string) => ReturnType<Bridge["run"]>;
};

function Connect({ run }: Pick<Props, "run">) {
  const [url, setUrl] = useState(defaultServer);
  const [key, setKey] = useState("");
  const valid = code.safeParse(key).success;
  return (
    <form
      className="connection-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && url.trim())
          void run({ op: "enter", url: url.trim(), code: key });
      }}
    >
      <label>
        中转地址
        <input
          type="url"
          required
          maxLength={240}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <label>
        我的连接密钥
        <input
          type="password"
          autoComplete="off"
          placeholder="粘贴自己的 A 端或 B 端密钥"
          value={key}
          onChange={(e) => setKey(e.target.value.trim())}
        />
      </label>
      {key && !valid && (
        <small role="alert">密钥格式不对，请完整复制管理员发给你的密钥。</small>
      )}
      <button className="primary" disabled={!valid || !url.trim()}>
        连接设备
        <ArrowRight />
      </button>
    </form>
  );
}

function Invitations({ run }: Pick<Props, "run">) {
  const [joining, join] = useState(false);
  const [value, set] = useState("");
  const [invite, show] = useState("");
  const [result, report] = useState("");
  const valid = code.safeParse(value).success;
  return (
    <div className="connection-form">
      <div className="line">
        <button aria-pressed={!joining} onClick={() => join(false)}>
          我来邀请
        </button>
        <button aria-pressed={joining} onClick={() => join(true)}>
          我有邀请码
        </button>
      </div>
      {joining ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) void run({ op: "bind", code: value }, "配对成功");
          }}
        >
          <label>
            伙伴的邀请码
            <input
              autoComplete="off"
              value={value}
              onChange={(e) => set(e.target.value.trim())}
              placeholder="粘贴伙伴发来的邀请码"
            />
          </label>
          {value && !valid && (
            <small role="alert">请完整粘贴伙伴发来的邀请码。</small>
          )}
          <button className="primary" disabled={!valid}>
            确认配对
          </button>
        </form>
      ) : (
        <>
          <p>把邀请码私发给伙伴，10 分钟内有效，只能用一次。</p>
          {invite && (
            <>
              <div className="line">
                <input
                  aria-label="我的邀请码"
                  value={invite}
                  readOnly
                  onFocus={(e) => e.target.select()}
                />
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(invite);
                      report("已复制");
                    } catch {
                      report("请点击邀请码手动复制");
                    }
                  }}
                >
                  <Copy />
                  复制
                </button>
              </div>
              <small role="status">{result}</small>
            </>
          )}
          <button
            className={invite ? "" : "primary"}
            onClick={async () => {
              const next = await run({ op: "invite" });
              if (next.code) {
                show(next.code);
                report("");
              }
            }}
          >
            {invite ? "重新生成邀请码" : "生成邀请码"}
          </button>
        </>
      )}
    </div>
  );
}

function Preferences({ s, run, pair }: Props & { pair: string }) {
  const duet = together(s) ? s.duet : undefined;
  const mode = duet?.mode;
  const reply = (action: "accept" | "decline") =>
    run({ op: "duet", action, pair, request: duet?.request });
  return (
    <>
      {mode && (
        <div className="team-option" data-incoming={mode === "asked"}>
          <div>
            <strong>
              {
                {
                  asked: "伙伴想同步桌宠位置",
                  asking: "等待伙伴同意位置同步",
                  linked: "正在同步桌宠位置",
                  motion: "同步桌宠位置",
                }[mode]
              }
            </strong>
            <small>
              双方同意后按屏幕比例同步，随时可停，断线后需重新邀请。
            </small>
          </div>
          {mode === "asked" ? (
            <div className="line">
              <button onClick={() => reply("decline")}>拒绝</button>
              <button className="primary" onClick={() => reply("accept")}>
                同意
              </button>
            </div>
          ) : (
            <button
              onClick={() =>
                run({
                  op: "duet",
                  pair,
                  action: mode === "motion" ? "ask" : "stop",
                })
              }
            >
              {mode === "motion"
                ? "邀请同步"
                : mode === "asking"
                  ? "取消邀请"
                  : "停止同步"}
            </button>
          )}
        </div>
      )}
      {s.outing && (
        <label className="team-option">
          <span>
            <strong>伙伴来串门</strong>
            <small>选「暂不接待」会送走当前访客。</small>
          </span>
          <select
            value={s.outing.mode}
            onChange={(e) =>
              run({
                op: "outing",
                body: { pair, mode: e.target.value as OutingState["mode"] },
              })
            }
          >
            {Object.entries(modes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {s.door && (
        <label className="team-option">
          <span>
            <strong>自动来信</strong>
            <small>伙伴能看到这个频率，手动来信不受影响。</small>
          </span>
          <select
            value={s.door.hours}
            onChange={(e) =>
              run(
                {
                  op: "door",
                  pair,
                  hours: Number(e.target.value) as Door["hours"],
                },
                "已更新来信频率",
              )
            }
          >
            <option value={0}>不接收</option>
            {[6, 12, 24].map((h) => (
              <option key={h} value={h}>
                每 {h} 小时最多一次
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

function Devices({ s, run }: Props) {
  return (
    <details className="fold team-devices">
      <summary>
        <Settings2 size={16} />
        设备与连接管理
        <ChevronDown size={16} />
      </summary>
      <dl>
        <dt>中转地址</dt>
        <dd>{s.server}</dd>
        <dt>实时连接</dt>
        <dd>{s.push ? "已连接" : "重连中"}</dd>
        <dt>上次同步</dt>
        <dd>
          {s.lastSync ? new Date(s.lastSync).toLocaleString() : "等待首次同步"}
        </dd>
        <dt>本机编号</dt>
        <dd>{s.account}</dd>
        {s.peer && (
          <>
            <dt>伙伴编号</dt>
            <dd>{s.peer}</dd>
          </>
        )}
      </dl>
      {s.managed && <small>换机请向管理员领取本端新密钥。</small>}
      <div className="line">
        <button
          onClick={() =>
            confirm(
              "移除本机连接、同步信件和待发记录？保留桌宠和对方的数据。要作废凭据，请在后台撤销设备。",
            ) && run({ op: "forget" }, "已移除本机连接")
          }
        >
          移除本机连接
        </button>
        {s.pair && !s.managed && (
          <button
            className="danger"
            onClick={() =>
              confirm(
                "解除配对并清除双方的配对信件、共享和素材缓存？对方另存的副本无法收回。",
              ) && run({ op: "unlink" }, "已解除配对")
            }
          >
            解除配对
          </button>
        )}
      </div>
    </details>
  );
}

function pairingStep(s: Snapshot) {
  if (!s.account)
    return {
      title: "连接这台电脑",
      tip: "两人填同一个中转地址，各用一把管理员发的密钥。连接后自动配对。",
    };
  if (!s.pair) {
    if (s.managed)
      return {
        title: "等伙伴连接",
        tip: "请伙伴在另一台电脑上使用另一把密钥。",
      };
    // 首次同步之前尚不知道账户类型，先不要给 A/B 端展示旧式邀请码。
    if (!s.lastSync)
      return {
        title: "正在确认配对",
        tip: "正在从中转获取配对信息。若长时间没有变化，请点右上角「同步」。",
      };
    return {
      title: "邀请一位伙伴",
      tip: "两台电脑都已连接同一中转后，一人生成邀请码，另一人输入即可。",
      invite: true,
    };
  }
  if (together(s)) {
    const status = peerStatus(s);
    return {
      title: "双方在线",
      tip:
        (status ? "伙伴状态 · " + status + "。" : "") +
        "桌宠会一起散步，也能互相串门。",
      online: true,
    };
  }
  if (!s.push)
    return {
      title: "正在重新连接",
      tip: "配对已保留。连上中转后，会自动更新伙伴的状态。",
    };
  return {
    title: "已配对，伙伴离线",
    tip: s.messages
      ? "可以先给伙伴留言，等对方上线就能看到。"
      : "伙伴打开桌宠后，就能一起玩了。",
  };
}

export function Pair({ s, run, page }: Props & { page: (tab: 2 | 3) => void }) {
  const { title, tip, invite, online } = pairingStep(s);
  return (
    <section className="friends">
      <div className="team-intro">
        <Teammates s={s} />
        <div>
          <h2>{title}</h2>
          <p>{tip}</p>
          {s.pair &&
            (online ? (
              <button className="primary" onClick={() => page(2)}>
                去互动
                <ArrowRight />
              </button>
            ) : (
              s.messages && (
                <button className="primary" onClick={() => page(3)}>
                  <Mail />
                  给伙伴留言
                </button>
              )
            ))}
        </div>
      </div>
      {!s.account ? (
        <Connect run={run} />
      ) : (
        <>
          {invite && <Invitations key={s.account} run={run} />}
          {s.pair && <Preferences s={s} pair={s.pair} run={run} />}
          <Devices s={s} run={run} />
        </>
      )}
    </section>
  );
}
