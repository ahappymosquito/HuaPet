// HuaPet 本地版工作区，提供首页待办、角色装扮与动作展示、桌宠设置。
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Paintbrush,
  Settings2,
  Plus,
  Trash2,
  Mic,
  ListChecks,
  Link2,
} from "lucide-react";
import { dress, prepareTransition } from "./companion";
import { Stage } from "./canvas";
import { Wardrobe } from "./wardrobe";
import { UpdateButton } from "./update-button";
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
const tabs = ["首页", "装扮与动作", "设置"];
const icons = [Home, Paintbrush, Settings2];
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
function TodoList({ s, run }: { s: Snapshot; run: Run }) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<"today" | "all" | "done">("today");
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [apiOpen, setApiOpen] = useState(false);
  const [endpoint, setEndpoint] = useState(s.todoApi?.endpoint ?? "");
  const [apiKey, setApiKey] = useState("");
  const recognition = useRef<any>(null);
  const todos = s.todos ?? [];
  const remaining = todos.filter((item) => !item.done).length;
  const visible = todos.filter((item) =>
    filter === "done" ? item.done : filter === "all" ? true : !item.done,
  );
  const add = async () => {
    const value = text.trim();
    if (!value) return;
    const result = await run({ op: "todo", action: "add", text: value });
    if (!result.error) setText("");
  };
  const listen = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const source = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const Constructor = source.SpeechRecognition ?? source.webkitSpeechRecognition;
    if (!Constructor) {
      setVoiceNote("当前环境不支持语音输入");
      return;
    }
    const next = new Constructor();
    next.lang = "zh-CN";
    next.interimResults = false;
    next.continuous = false;
    next.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) setText((value) => (value ? value + " " + transcript : transcript));
      setVoiceNote("已识别语音，可以继续编辑后添加");
    };
    next.onend = () => setListening(false);
    recognition.current = next;
    setVoiceNote("正在听，请说出一条待办");
    setListening(true);
    next.start();
  };
  const saveApi = async () => {
    const result = await run({
      op: "todoApi",
      action: "save",
      endpoint: endpoint.trim(),
      key: apiKey,
    });
    if (!result.error) {
      setApiKey("");
      setApiOpen(false);
    }
  };
  const addWithApi = async () => {
    const value = text.trim();
    if (!value) return;
    const result = await run({ op: "todoApi", action: "add", text: value });
    if (!result.error) setText("");
  };
  return (
    <section className="todo-home">
      <div className="todo-hero">
        <div>
          <div className="todo-kicker"><ListChecks size={18} /> 我的待办</div>
          <h1>今天要做什么？</h1>
          <p>{remaining ? `${remaining} 项待完成，先处理最重要的一件。` : "今天的清单已经清空了。"}</p>
        </div>
        <div className="todo-date">{new Date().toLocaleDateString("zh-CN", { weekday: "long", month: "long", day: "numeric" })}</div>
      </div>
      <form className="todo-add" onSubmit={(event) => { event.preventDefault(); void add(); }}>
        <input value={text} maxLength={120} placeholder="添加任务" aria-label="新增待办" onChange={(event) => setText(event.target.value)} />
        <button type="button" className={listening ? "voice-button listening" : "voice-button"} aria-label={listening ? "停止语音输入" : "语音输入"} title={listening ? "停止语音输入" : "语音输入"} onClick={listen}><Mic /></button>
        <button className="primary" disabled={!text.trim()}><Plus />添加</button>
      </form>
      {voiceNote && <small className="todo-note" role="status">{voiceNote}</small>}
      <div className="todo-tabs" role="group" aria-label="待办筛选">
        {([["today", "我的一天"], ["all", "全部"], ["done", "已完成"]] as const).map(([id, label]) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
      </div>
      <div className="todo-items" role="list">
        {visible.length ? visible.map((item) => (
          <div className="todo-item" role="listitem" key={item.id}>
            <label><input type="checkbox" checked={item.done} onChange={() => void run({ op: "todo", action: "toggle", id: item.id })} /><span className={item.done ? "done" : undefined}>{item.text}</span></label>
            <button className="icon-button" title="删除待办" aria-label="删除待办" onClick={() => void run({ op: "todo", action: "remove", id: item.id })}><Trash2 /></button>
          </div>
        )) : <p className="empty-todo">还没有符合条件的任务，写下一件想完成的小事吧。</p>}
      </div>
      <div className="todo-footer">
        <button className="todo-api-toggle" onClick={() => setApiOpen((open) => !open)}><Link2 size={16} />{s.todoApi?.configured ? "API 已接入" : "接入 API"}</button>
        {s.todoApi?.configured && <button onClick={addWithApi} disabled={!text.trim()}>让 API 整理并添加</button>}
      </div>
      {apiOpen && <section className="todo-api" aria-label="待办 API 设置">
        <strong>待办 API</strong>
        <small>填写一个接收 POST JSON 的接口。请求内容包含 text 和 action。</small>
        <input value={endpoint} onChange={(event) => setEndpoint(event.target.value)} placeholder="https://example.com/todos" aria-label="待办 API 地址" />
        <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} type="password" placeholder="Bearer API 密钥（可选）" aria-label="待办 API 密钥" />
        <button className="primary" onClick={() => void saveApi()}>保存 API</button>
      </section>}
    </section>
  );
}

const localToggles = [
  ["autoStart", "开机自启", "登录 Windows 后自动启动桌宠。"],
  ["hideFullscreen", "全屏时隐藏", "进入全屏或演示时暂时隐藏桌宠。"],
  ["roam", "桌面散步", "让桌宠在当前屏幕走走停停。"],
  ["inertia", "抛掷和回弹", "拖动桌宠时保留轻微惯性。"],
  ["bubbles", "心情气泡", "偶尔显示一句轻松的本地气泡。"],
  ["dnd", "勿扰", "暂时隐藏桌宠，待办仍然保留。"],
  ["reduced", "减少动态效果", "暂停表演和散步，保留静态桌宠。"],
] as const;
function LocalSettings({ s, run }: { s: Snapshot; run: Run }) {
  const p = s.prefs;
  const size = p.autoSize ? (s.desktopSize ?? p.size) : p.size;
  const [drag, setDrag] = useState<number>();
  return (
    <section className="local-settings">
      <section className="size-setting">
        <div className="row">
          <div>
            <h2>桌宠大小</h2>
            <small>拖动滑杆即可调整桌面上的显示尺寸。</small>
          </div>
          <button
            aria-pressed={p.autoSize}
            onClick={() =>
              void run({ op: "preferences", patch: { autoSize: !p.autoSize, size } })
            }
          >
            跟随屏幕
          </button>
        </div>
        <label className="line">
          <small>小</small>
          <input
            type="range"
            aria-label="桌宠大小"
            min="80"
            max="240"
            value={drag ?? size}
            onChange={(event) => {
              const value = +event.target.value;
              setDrag(value);
              void run({ op: "preferences", patch: { size: value, autoSize: false } }).finally(() =>
                setDrag((last) => (last === value ? undefined : last)),
              );
            }}
          />
          <small>大</small>
          <strong>{drag ?? size} px</strong>
        </label>
      </section>
      <section className="settings-list">
        {localToggles.map(([key, title, desc]) => (
          <label className="row" key={key}>
            <span>
              {title}
              <small>{desc}</small>
            </span>
            <input
              type="checkbox"
              checked={p[key]}
              onChange={(event) =>
                void run({ op: "preferences", patch: { [key]: event.target.checked } })
              }
            />
          </label>
        ))}
      </section>
    </section>
  );
}

function MotionBoard({ s, run }: { s: Snapshot; run: Run }) {
  const [groupIndex, pickGroup] = useState(0);
  return (
    <section className="motion-board">
      <div className="row title">
        <div>
          <h2>动作展示</h2>
          <small>点一下动作，桌宠会立刻回应。</small>
        </div>
        <strong>{Object.keys(tricks).length} 个动作</strong>
      </div>
      <div className="line play-groups" role="group" aria-label="动作分类">
        {groups.map((group, index) => (
          <button
            key={group.title}
            aria-pressed={groupIndex === index}
            onClick={() => pickGroup(index)}
          >
            {group.title}
          </button>
        ))}
      </div>
      <div className="grid motion-grid">
        {groups[groupIndex].items.map((motion) => (
          <button
            key={motion}
            disabled={s.prefs.reduced}
            onClick={() => void run({ op: "do", motion })}
          >
            <span aria-hidden="true">{trickIcons[motion]}</span>
            {tricks[motion]}
          </button>
        ))}
      </div>
      {s.prefs.reduced && <p>关闭设置中的「减少动态效果」即可播放动作。</p>}
    </section>
  );
}
function App() {
  const [s, set] = useState<Snapshot>(),
    [scene, play] = useState<Scene>(),
    [tab, go] = useState(0),
    [note, tell] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    window.pet.listen(set);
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
    window.pet.play(play);
    window.pet.home(() => {
      go(0);
      document.querySelector("main")?.scrollTo(0, 0);
      tell("");
    });
    void window.pet.run({ op: "state" }).then((r) => {
      if (r.startPage === "wardrobe") go(1);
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
      c.op === "preferences" ||
      c.op === "todo" ||
      (c.op === "backdrop" && c.action === "read") ||
      c.op === "save" ||
      c.op === "selectPet" ||
      c.op === "outfit" ||
      c.op === "skirt" ||
      c.op === "introSeen"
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
  const page = (i: number) => {
    go(i);
    document.querySelector("main")?.scrollTo(0, 0);
    tell("");
  };
  return (
    <div className="shell">
      <aside>
        <div className="local-brand">
          <img src="./icon.png" width="38" height="38" alt="" />
          <span>
            <strong>HuaPet</strong>
            <small>本地桌宠</small>
          </span>
        </div>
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
              </button>
            );
          })}
        </nav>
        <footer><small>数据保存在本机</small></footer>
      </aside>
      <main>
        <div className="top">
          <strong>{tabs[tab]}</strong>
          {tab === 0 && (
            <button
              disabled={busy}
              onClick={() => run({ op: "recover" }, "桌宠已回到主屏右下角")}
            >
              <Home />
              {s.prefs.dnd ? "关闭勿扰并找回" : "找回桌宠"}
            </button>
          )}
        </div>
        {s.error && <p role="status">{s.error}</p>}
        <fieldset disabled={busy}>
          {tab === 0 && <TodoList s={s} run={run} />}
          {tab === 1 && <><Wardrobe s={s} run={run} /><MotionBoard s={s} run={run} /></>}
          {tab === 2 && <LocalSettings s={s} run={run} />}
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
