// HuaPet 中转后台。管理员直发、重签和撤销设备密钥，旧情侣账户可继续登录。
const $ = (id) => document.getElementById(id),
  content = $("content"),
  nav = $("nav");
let token = "",
  config,
  busy = false;
function el(tag, cls, ...parts) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...parts);
  return n;
}
const note = (text) => el("p", "", text),
  head = (text) => el("h2", "", text),
  actions = (...items) => el("div", "actions", ...items),
  row = (...items) => el("div", "row", ...items);
const date = (ms) => new Date(ms).toLocaleString("zh-CN", { hour12: false });
function button(text, fn, style = "") {
  const b = el("button", style, text);
  b.type = "button";
  b.onclick = () => run(fn);
  return b;
}
function field(label, type, key, options = {}) {
  const input = el("input");
  Object.assign(input, { name: key, type, required: true, ...options });
  return el("label", "", label, input);
}
const pass = (label, key, existing = false) =>
  field(label, "password", key, {
    minLength: 12,
    maxLength: 128,
    autoComplete: existing ? "current-password" : "new-password",
  });
function form(caption, children, submit) {
  const f = el("form", "", ...children, el("button", "", caption));
  f.onsubmit = (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(f));
    run(() => submit(body));
  };
  return f;
}
async function api(path, data) {
  const res = await fetch("/portal/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    redirect: "error",
  });
  if (!res.ok) {
    if (res.status === 401 && token) {
      token = "";
      entry("login");
    }
    throw Error(
      {
        400: "请检查账户格式、密码长度和密钥。",
        401: "登录信息无效、账户已停用或会话已过期。",
        403: "请核对权限、当前密码和邀请码有效期。",
        409: "账户名已占用、名额不足或设置与当前人数冲突。",
        429: "操作较频繁，请稍后再试。",
      }[res.status] || "中转请求失败，请稍后重试。",
    );
  }
  return res.json();
}
async function run(fn) {
  if (busy) return;
  busy = true;
  $("notice").textContent = "";
  document.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    await fn();
  } catch (e) {
    $("notice").textContent = e.message;
    $("notice").scrollIntoView({ block: "nearest" });
  } finally {
    busy = false;
    document.querySelectorAll("button").forEach((b) => (b.disabled = false));
  }
}
function title(tag, text, sub) {
  $("eyebrow").textContent = tag;
  $("title").textContent = text;
  $("subtitle").textContent = sub;
}
function entry(mode) {
  nav.replaceChildren();
  const setup = mode === "setup",
    login = mode === "login";
  title(
    "HuaPet 中转",
    setup ? "设置站点管理员" : "双人配对管理",
    setup
      ? "初始化后，直接为两台电脑生成密钥。"
      : "管理员在这里发放密钥。收到密钥后，在桌宠的「配对」页连接即可。",
  );
  const fields = [
    field("账户名", "text", "name", {
      pattern: "[a-zA-Z0-9_\\-]{3,32}",
      placeholder: "3–32 位英文字母、数字、_ 或 -",
      autocomplete: "username",
    }),
    pass("密码 · 12–128 位", "password", login),
  ];
  if (!login) fields.push(pass("再次输入密码", "repeat"));
  if (setup || (!login && !config.open))
    fields.push(
      field(setup ? "服务器初始化码" : "情侣邀请码", "password", "ticket", {
        autocomplete: "off",
        minLength: 16,
        maxLength: 100,
      }),
    );
  const label = login ? "登录" : setup ? "创建管理员" : "注册情侣账户";
  const box = el(
    "article",
    "entry",
    head(label),
    form(label, fields, async (data) => {
      if (!login && data.password !== data.repeat)
        throw Error("两次输入的密码不同。");
      delete data.repeat;
      if (setup) data.setup = true;
      token = (await api(login ? "login" : "register", data)).token;
      await home();
    }),
  );
  if (setup) box.append(note("请使用安装终端显示的初始化码，有效期 30 分钟。"));
  else
    box.append(
      button(
        login
          ? config.open
            ? "注册一对情侣"
            : "使用邀请码注册"
          : "已有账户，返回登录",
        () => entry(login ? "register" : "login"),
        "light",
      ),
    );
  content.replaceChildren(box);
}
function showSecret(label, text, value, second) {
  const box = $("keys");
  box.replaceChildren();
  for (const [index, key] of (second ? [value, second] : [value]).entries()) {
    const caption = second ? (index ? "B 端密钥" : "A 端密钥") : label;
    const input = el("input");
    input.readOnly = true;
    input.value = key;
    input.setAttribute("aria-label", caption);
    const copy = button("复制", async () => {
      try {
        await navigator.clipboard.writeText(key);
        copy.textContent = "已复制";
      } catch {
        input.select();
        copy.textContent = "请手动复制";
      }
    });
    box.append(row(el("b", "", caption), copy), input);
  }
  $("keyTitle").textContent = label;
  $("hint").textContent = text;
  $("secret").showModal();
}
$("secret").onclose = () => {
  $("keys").replaceChildren();
};
$("done").onclick = () => $("secret").close();
function deviceActions(a, slot) {
  const label = slot.toUpperCase() + " 端";
  const linked = slot === "a" ? a.linkedA : a.linkedB;
  const request = (action) => api("device", { name: a.name, slot, action });
  return actions(
    el("small", "", label + (linked ? "已绑定" : "待连接")),
    button(
      "重发",
      async () => {
        if (
          !confirm(
            "重发 " +
              label +
              " 密钥？旧密钥立即失效，原设备将在新密钥兑换后下线。",
          )
        )
          return;
        const result = await request("issue");
        showSecret(
          a.name + " · " + label,
          "仅显示一次，请在 " + date(result.expires) + " 前兑换。",
          result.code,
        );
      },
      "light",
    ),
    button(
      "撤销",
      async () => {
        if (!confirm("让 " + label + " 下线并作废其未使用密钥？")) return;
        await request("revoke");
        await home();
      },
      "warn",
    ),
  );
}
function admin(s) {
  title(
    "站点管理",
    "双人配对",
    s.accounts.length +
      " / " +
      s.capacity +
      " 对已创建" +
      (s.adminUntil ? " · 测试管理员有效至 " + date(s.adminUntil) : ""),
  );
  const open = el("input");
  open.type = "checkbox";
  open.checked = s.open;
  const settings = form(
    "保存设置",
    [
      el("label", "", open, " 允许多对情侣自行注册"),
      field("情侣账户总上限", "number", "capacity", {
        value: s.capacity,
        min: 1,
        max: 1000,
      }),
    ],
    async (data) => {
      await api("settings", {
        open: open.checked,
        capacity: Number(data.capacity),
      });
      await home();
    },
  );
  const list = el("div");
  if (!s.accounts.length)
    list.append(el("p", "empty", "还没有配对，先为两台电脑生成密钥。"));
  for (const a of s.accounts) {
    list.append(
      el(
        "div",
        "item",
        el(
          "span",
          "",
          a.name,
          el(
            "small",
            "",
            (a.direct ? "管理员发放 · " : "情侣账户 · ") + date(a.created),
          ),
        ),
        ...(a.direct && !a.disabled
          ? [deviceActions(a, "a"), deviceActions(a, "b")]
          : []),
        el(
          "b",
          "status" + (a.disabled ? "" : " yes"),
          a.disabled ? "已停用" : "正常",
        ),
        button(
          a.disabled ? "恢复" : "停用",
          async () => {
            if (
              !a.disabled &&
              !confirm(
                "停用 " +
                  a.name +
                  " 会注销双方设备和网页会话。恢复后需要重新申请密钥。",
              )
            )
              return;
            await api("access", { name: a.name, disabled: !a.disabled });
            await home();
          },
          a.disabled ? "light" : "warn",
        ),
      ),
    );
  }
  content.replaceChildren(
    el(
      "article",
      "",
      head("新建配对"),
      form(
        "生成 A、B 两把密钥",
        [
          field("配对代号", "text", "name", {
            placeholder: "例如 lulu-01",
            pattern: "[a-zA-Z0-9_\\-]{3,32}",
            title: "3–32 位英文字母、数字、_ 或 -",
            autocomplete: "off",
          }),
        ],
        async (data) => {
          const keys = await api("pairs", data);
          showSecret(
            "分开发给两个人",
            "密钥仅显示一次，请在 " + date(keys.expires) + " 前分别兑换。",
            keys.a,
            keys.b,
          );
          await home();
        },
      ),
    ),
    el(
      "article",
      "",
      head("两台电脑怎么连"),
      note("1. 分别私发 A、B 密钥，每人一把。"),
      note("2. 打开 HuaPet → 配对，确认中转地址为 " + location.origin + "。"),
      note(
        "3. 各自粘贴密钥并连接。24 小时内可用一次，连接后无需每天重新输入。",
      ),
    ),
    el(
      "article",
      "wide",
      row(head("配对列表"), button("刷新状态", home, "light")),
      note("丢失密钥可以单独重发。撤销会断开对应设备，停用会断开双方。"),
      list,
    ),
    el(
      "details",
      "wide",
      el("summary", "", "高级设置 · 配对上限和旧版注册"),
      el(
        "article",
        "",
        settings,
        button(
          "生成旧版情侣邀请码",
          async () =>
            showSecret(
              "情侣邀请码",
              "24 小时内可使用一次，用于注册旧版情侣账户。",
              (await api("ticket", {})).code,
            ),
          "light",
        ),
      ),
    ),
  );
}
function device(key, state) {
  const label = key.toUpperCase() + " 端";
  return el(
    "article",
    "",
    row(
      actions(
        el("span", "slot " + key, key.toUpperCase()),
        el("h3", "", label + " 桌宠"),
      ),
      el(
        "span",
        "status" + (state.connected ? " yes" : ""),
        state.connected ? "已绑定" : "待连接",
      ),
    ),
    note(
      state.pending
        ? "密钥待兑换。重新申请后上一把未使用的密钥立即作废。"
        : state.connected
          ? "换机时申请新密钥。新设备兑换成功后旧设备自动下线。"
          : "在桌宠的「配对」中填写中转地址和本端密钥，即可连接。",
    ),
    actions(
      button(state.connected ? "申请换机密钥" : "申请连接密钥", async () => {
        const value = (await api("key", { slot: key })).code;
        showSecret(
          label + "连接密钥",
          "15 分钟内使用一次。只交给本端使用者。中转地址为 " + location.origin,
          value,
        );
        await home();
      }),
      ...(state.connected || state.pending
        ? [
            button(
              "撤销",
              async () => {
                if (
                  confirm(
                    "撤销 " + label + " 的连接及未使用密钥？信箱记录会保留。",
                  )
                ) {
                  await api("revoke", { slot: key });
                  await home();
                }
              },
              "warn",
            ),
          ]
        : []),
    ),
  );
}
async function couple(s) {
  title(
    "过去 7 天",
    "我们的互动",
    s.total + " 封心意 · " + s.answered + " 次回礼",
  );
  const list = el("div"),
    next = button("更早的记录", () => page(), "light");
  let cursor;
  async function page() {
    const data = await api("history" + (cursor ? "?before=" + cursor : ""));
    if (!data.items.length && !cursor)
      list.append(
        el("p", "empty", "还没有来信。连接两台桌宠后，试着送一朵花。"),
      );
    for (const m of data.items) {
      list.append(
        el(
          "div",
          "item",
          el(
            "b",
            "slot " + m.sender.toLowerCase(),
            m.sender === "A" ? "A → B" : "B → A",
          ),
          el(
            "span",
            "",
            m.kind + (m.automatic ? " · 自动" : ""),
            el("small", "", date(m.created)),
          ),
          el(
            "span",
            m.answer ? "" : "muted",
            m.answer ? "回礼 · " + m.answer : "尚未回礼",
            el("small", "", m.answer ? date(m.answeredAt) : ""),
          ),
        ),
      );
      cursor = m.id;
    }
    next.hidden = !data.more;
  }
  content.replaceChildren(
    device("a", s.a),
    device("b", s.b),
    el(
      "article",
      "wide",
      row(head("互动记录"), button("刷新", home, "light")),
      note("中转地址　" + location.origin),
      list,
      next,
    ),
  );
  await page();
}
async function home() {
  const s = await api("home");
  nav.replaceChildren(
    el("small", "", s.name),
    button("修改密码", password, "quiet"),
    button(
      "退出",
      async () => {
        await api("logout", {});
        token = "";
        await start();
      },
      "quiet",
    ),
  );
  if (s.admin) admin(s);
  else await couple(s);
}
function password() {
  content.replaceChildren(
    el(
      "article",
      "entry",
      head("修改密码"),
      form(
        "保存并重新登录",
        [
          pass("当前密码", "password", true),
          pass("新密码 · 至少 12 位", "next"),
          pass("再次输入新密码", "repeat"),
        ],
        async (data) => {
          if (data.repeat !== data.next) throw Error("两次输入的密码不同。");
          delete data.repeat;
          await api("password", data);
          token = "";
          await start();
        },
      ),
      button("返回", home, "light"),
    ),
  );
}
async function start() {
  config = await api("status");
  entry(config.configured ? "login" : "setup");
}
run(start);
