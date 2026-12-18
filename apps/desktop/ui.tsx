// HuaPet 小窝、装扮与舞台入口，连接合影相册、双人状态、设置、正式版更新、天气关心、配对与 Codex 联动、互动和信箱。
import { Pair } from "./friends";
import { PairPresence } from "./teammates";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Mail,
  Paintbrush,
  Send,
  Users,
  ArrowRight,
  RefreshCw,
  Settings2,
  ChevronRight,
} from "lucide-react";
import { dress, prepareTransition } from "./companion";
import { InteractionPage } from "./interaction";
import { Inbox } from "./inbox";
import { Stage } from "./canvas";
import { UpdateButton } from "./update-button";
import { WeatherCard, WeatherSettings } from "./weather-panel";
import { Wardrobe } from "./wardrobe";
import { CodexSettings } from "./pairing";
import { Identity, Personalization, peerName, peerStatus } from "./personal";
import { journey } from "./journey";
import {
  tricks,
  groups,
  trickIcons,
  type Command,
  type Scene,
  type Snapshot,
  type UpdateInfo,
  type Bridge,
} from "./model";
const isStage = location.hash === "#stage";
const tabs = ["小窝", "装扮", "互动", "信箱", "配对", "设置"];
const icons = [Home, Paintbrush, Send, Mail, Users, Settings2];
type Run = (c: Command, message?: string) => ReturnType<Bridge["run"]>;
function Feedback({ s, version }: { s: Snapshot; version: string }) {
  const [detail, edit] = useState("");
  const [result, report] = useState("");
  const body = [
    "HuaPet " + version + (s.linux ? " · Linux" : " · Windows"),
    "配对 " +
      (s.pair ? "已配对" : "未配对") +
      " · 推送 " +
      (s.push ? "已连接" : "未连接") +
      " · Codex " +
      (s.codex?.listening ? "监听中" : "未监听"),
    "桌宠 " +
      (s.desktopSize ?? s.prefs.size) +
      " px · 减少动态 " +
      (s.prefs.reduced ? "开" : "关"),
    detail.trim(),
  ].join("\n");
  return (
    <details className="fold feedback">
      <summary>问题反馈</summary>
      <label>
        遇到了什么问题？
        <textarea
          maxLength={500}
          rows={3}
          placeholder="做了什么、实际发生了什么、希望看到什么"
          value={detail}
          onChange={(e) => {
            edit(e.target.value);
            report("");
          }}
        />
      </label>
      <small>附上版本、连接状态和桌宠显示设置。请勿填写密钥或私信内容。</small>
      <div className="line">
        <button
          disabled={!detail.trim()}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(body);
              report("已复制，可粘贴给开发者");
            } catch {
              report("复制失败，请选中下方文字手动复制");
            }
          }}
        >
          复制反馈
        </button>
        <small role="status">{result}</small>
      </div>
      {result.startsWith("复制失败") && (
        <textarea readOnly value={body} aria-label="反馈内容" />
      )}
    </details>
  );
}
function UpdateSettings({
  run,
  s,
  status,
}: {
  run: Run;
  s: Snapshot;
  status: UpdateInfo;
}) {
  const [url, setUrl] = useState(
    status.source.startsWith("https:") ? status.source : "",
  );
  const busy =
    status.checking || status.progress !== undefined || !!status.pending;
  const save = (change: {
    auto?: boolean;
    customAuto?: boolean;
    https?: string;
  }) => run({ op: "upgrade", task: "save", ...change });
  return (
    <section className="updating">
      <Feedback version={status.current} s={s} />
      <h2>软件更新 · {status.current}</h2>
      <label className="row">
        <span>
          自动检查 GitHub 正式版
          <small>
            启动时及每 6 小时检查一次。发现新版时，左下角会出现下载图标。
          </small>
        </span>
        <input
          type="checkbox"
          checked={status.auto}
          disabled={busy}
          onChange={(e) => void save({ auto: e.target.checked })}
        />
      </label>
      <p role="status">
        {status.note || "点击下载后会自动验签并重启 HuaPet。"}
      </p>
      <div className="line">
        <button
          disabled={busy}
          onClick={() => void run({ op: "upgrade", task: "check" })}
        >
          立即检查更新
        </button>
        <UpdateButton status={status} run={run} />
      </div>
      <details>
        <summary>高级选项 · 本地目录与自定义更新源</summary>
        <p>
          {status.source ||
            "可选择已下载的签名包所在目录，或使用自建 HTTPS 直链。"}
        </p>
        <div className="line">
          <button
            disabled={busy}
            onClick={() => {
              void run({ op: "upgrade", task: "folder" }).then((r) => {
                if (r.update && !r.update.source.startsWith("https:"))
                  setUrl("");
              });
            }}
          >
            选择更新目录
          </button>
          <button
            disabled={busy || !status.source}
            onClick={() => void run({ op: "upgrade", task: "custom" })}
          >
            检查自定义源
          </button>
        </div>
        <div className="line">
          <input
            aria-label="更新包地址"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="HTTPS 更新包直链"
          />
          <button
            disabled={busy || !url.trim()}
            onClick={() => void save({ https: url.trim() })}
          >
            使用此地址
          </button>
        </div>
        <label className="row">
          <span>
            自动下载自定义源更新<small>通过验签后，下次启动时启用。</small>
          </span>
          <input
            type="checkbox"
            disabled={busy || !status.source}
            checked={status.customAuto}
            onChange={(e) => void save({ customAuto: e.target.checked })}
          />
        </label>
      </details>
    </section>
  );
}
function App() {
  const [s, set] = useState<Snapshot>(),
    [scene, play] = useState<Scene>(),
    [tab, go] = useState(0),
    [friends, showFriends] = useState(true),
    [groupIndex, pickGroup] = useState(0),
    [note, tell] = useState(""),
    [busy, lock] = useState(false);
  const [update, showUpdate] = useState<UpdateInfo>();
  const [focus, compose] = useState(0);
  const [opened, open] = useState("");
  useEffect(() => {
    window.pet.listen(set);
    if (!isStage) {
      window.pet.update(showUpdate);
      void window.pet.run({ op: "upgrade", task: "status" }).then((r) => {
        if (r.update) showUpdate((previous) => previous ?? r.update);
      });
    }
    window.pet.size((size, autoSize) =>
      set(
        (prev) =>
          prev && {
            ...prev,
            desktopSize: size,
            prefs: { ...prev.prefs, size, autoSize },
          },
      ),
    );
    window.pet.tasks((codex) =>
      set((previous) => previous && { ...previous, codex }),
    );
    window.pet.play(play);
    window.pet.home((album) => {
      go(album ? 2 : 0);
      if (album) showFriends(true);
      document.querySelector("main")?.scrollTo(0, 0);
      open("");
      tell("");
    });
    window.pet.inbox((id) => {
      go(3);
      open(id ?? "");
      compose((v) => v + 1);
      if (id) void window.pet.run({ op: "open", id });
    });
    void window.pet.run({ op: "state" }).then((r) => {
      if (r.startPage === "wardrobe") go(1);
      if (r.startPage === "interaction") go(2);
      if (r.startPage === "pair") go(4);
      if (r.state) set(r.state);
      else tell(r.error || "无法加载");
    });
  }, []);
  useEffect(() => {
    if (note) {
      const t = setTimeout(() => tell(""), 4000);
      return () => clearTimeout(t);
    }
  }, [note]);
  if (!s) return <>{note}</>;
  if (isStage) return <Stage stage state={s} scene={scene} />;
  const run: Run = async (c, message) => {
    if (
      c.op === "upgrade" ||
      c.op === "preferences" ||
      c.op === "profile" ||
      (c.op === "backdrop" && c.action === "read") ||
      c.op === "save" ||
      c.op === "selectPet" ||
      c.op === "outfit" ||
      c.op === "skirt" ||
      c.op === "introSeen" ||
      c.op === "open" ||
      c.op === "message"
    ) {
      const result = await window.pet.run(c);
      if (result.error || message) tell(result.error || message || "");
      return result;
    }
    if (busy) return { error: "请稍候" };
    lock(true);
    try {
      const result = await window.pet.run(c);
      tell(result.error || message || "");
      return result;
    } finally {
      lock(false);
    }
  };
  const unread = s.mail.filter((m) => !m.seen).length;
  const page = (i: number) => {
    showFriends(true);
    go(i);
    document.querySelector("main")?.scrollTo(0, 0);
    open("");
    tell("");
  };
  return (
    <div className="shell">
      <aside>
        <Identity s={s} run={run} />
        <nav>
          {tabs.map((v, i) => {
            const Icon = icons[i];
            return (
              <button
                key={v}
                aria-current={i === tab ? "page" : undefined}
                onClick={() => page(i)}
              >
                <Icon />
                {v}
                {i === 3 && !!unread && <b>{unread}</b>}
              </button>
            );
          })}
        </nav>
        <footer>
          <UpdateButton status={update} run={run} compact />
          <PairPresence s={s} toPair={() => page(4)} />
        </footer>
      </aside>
      <main>
        <div className="top">
          {tab === 4 && s.codex ? (
            <div className="pair-switch" role="group" aria-label="配对与联动">
              <button aria-pressed={friends} onClick={() => showFriends(true)}>
                双人配对
              </button>
              <button
                aria-pressed={!friends}
                onClick={() => showFriends(false)}
              >
                Codex 联动
              </button>
            </div>
          ) : (
            <strong>{tabs[tab]}</strong>
          )}
          {tab === 0 && (
            <button
              disabled={busy}
              onClick={() => run({ op: "recover" }, "桌宠已回到主屏右下角")}
            >
              <Home />
              {s.prefs.dnd ? "关闭勿扰并找回" : "找回桌宠"}
            </button>
          )}
          {s.pending > 0 && <small>{s.pending} 封待投递</small>}
          {s.account && (
            <button disabled={busy} onClick={() => run({ op: "sync" })}>
              <RefreshCw />
              同步
            </button>
          )}
        </div>
        {s.error && <p role="status">{s.error}</p>}
        <fieldset disabled={busy}>
          {tab === 0 && (
            <>
              <section className="meadow">
                <div className="greeting">
                  <h1>{s.pet.displayName}</h1>
                  <p>
                    {s.prefs.dnd
                      ? "正在勿扰，信箱依旧开着。"
                      : s.prefs.reduced
                        ? "今天安安静静地陪着你。"
                        : s.outing?.current
                          ? journey(s.outing).hint
                          : s.pair
                            ? peerStatus(s)
                              ? peerName(s) + " · " + peerStatus(s)
                              : "点红爪印看私信，点任务气泡回 Codex。"
                            : s.codex?.enabled
                              ? "右键回小窝，点任务气泡回 Codex。"
                              : "左键点开小菜单，拖动提起，右键回小窝。"}
                  </p>
                  <button
                    className="primary"
                    onClick={() => page(s.pair ? 3 : 2)}
                  >
                    <Send />
                    {s.pair ? "留句话" : "去互动"}
                    <ArrowRight />
                  </button>
                </div>
                {s.pair ? (
                  <button
                    className="meadow-pet"
                    aria-label="打开配对信箱"
                    onClick={() => {
                      page(3);
                      compose((v) => v + 1);
                    }}
                  >
                    <Stage state={s} scene={scene} />
                  </button>
                ) : (
                  <Stage state={s} scene={scene} />
                )}
              </section>
              <WeatherCard s={s} run={run} />
              <div className="row title">
                <h2>陪它玩一会儿</h2>
                <button onClick={() => page(1)}>
                  换装扮
                  <ChevronRight />
                </button>
              </div>
              <div
                className="line play-groups"
                role="group"
                aria-label="动作分类"
              >
                {groups.map((g, i) => (
                  <button
                    key={g.title}
                    aria-pressed={groupIndex === i}
                    onClick={() => pickGroup(i)}
                  >
                    {g.title}
                  </button>
                ))}
                <small>共 {Object.keys(tricks).length} 个动作</small>
              </div>
              <div className="grid">
                {groups[groupIndex].items.map((motion) => (
                  <button
                    key={motion}
                    disabled={s.prefs.reduced}
                    onClick={() => run({ op: "do", motion })}
                  >
                    <span aria-hidden="true">{trickIcons[motion]}</span>
                    {tricks[motion]}
                  </button>
                ))}
              </div>
              {s.prefs.reduced && (
                <p>在设置里关闭「减少动态效果」即可播放动作。</p>
              )}
            </>
          )}
          {tab === 1 && <Wardrobe s={s} run={run} />}
          {tab === 5 && (
            <>
              <Personalization s={s} run={run} />
              <WeatherSettings s={s} run={run} />
              {update && <UpdateSettings run={run} s={s} status={update} />}
            </>
          )}
          {tab === 2 && (
            <InteractionPage
              key={s.pair ?? "single"}
              s={s}
              run={run}
              page={page}
            />
          )}
          {tab === 3 && (
            <Inbox
              key={s.pair ?? "single"}
              s={s}
              run={run}
              focus={focus}
              opened={opened}
              scene={scene}
              open={open}
              compose={() => compose((v) => v + 1)}
              toPair={() => page(4)}
              clearScene={() => play(undefined)}
            />
          )}
          {tab === 4 && (
            <>
              {s.codex && !friends && (
                <CodexSettings s={s} state={s.codex} run={run} />
              )}
              <div hidden={!!s.codex && !friends}>
                <Pair s={s} run={run} page={page} />
              </div>
            </>
          )}
        </fieldset>
      </main>
      {note && <output>{note}</output>}
    </div>
  );
}
const atlas = new Image();
atlas.src = "costume.png";
void atlas
  .decode()
  .then(() => {
    prepareTransition(() => document.createElement("canvas"));
    dress(atlas);
    createRoot(document.getElementById("root")!).render(<App />);
  })
  .catch(() => {
    document.getElementById("root")!.textContent =
      "未能加载角色素材，请检查完整安装目录。";
  });
