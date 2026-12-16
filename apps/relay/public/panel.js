// 花伴网页后台。登录态只保留在当前页面，用户内容通过文本节点显示。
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
    "花伴中转",
    setup ? "设置站点管理员" : "两个人的来信",
    setup ? "初始化后，可邀请第一对情侣。" : "一个情侣账户，连接两只桌宠。",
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
  if (setup)
    box.append(
      note(
        "请使用安装终端显示的初始化码，有效期 30 分钟。管理员与情侣账户分开使用。",
      ),
    );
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
function showSecret(label, text, value) {
  $("value").value = value;
  $("keyTitle").textContent = label;
  $("hint").textContent = text;
  $("copy").textContent = "复制";
  $("secret").showModal();
}
$("secret").onclose = () => {
  $("value").value = "";
};
$("done").onclick = () => $("secret").close();
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("value").value);
    $("copy").textContent = "已复制";
  } catch {
    $("value").select();
    $("copy").textContent = "请手动复制";
  }
};
function admin(s) {
  title(
    "站点管理",
    "情侣账户",
    s.accounts.length +
      " / " +
      s.capacity +
      " 对已注册 · " +
      (s.open ? "开放注册" : "仅限邀请"),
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
    list.append(
      el("p", "empty", "还没有情侣账户。生成一枚邀请码，邀请第一对。"),
    );
  for (const a of s.accounts) {
    list.append(
      el(
        "div",
        "item",
        el("span", "", a.name, el("small", "", "注册于 " + date(a.created))),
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
    el("article", "", head("注册设置"), settings),
    el(
      "article",
      "",
      head("邀请一对情侣"),
      note(
        "一枚邀请码可注册一个情侣账户，有效期 24 小时。关闭公开注册后，已发出的邀请仍可使用。",
      ),
      button(
        "生成邀请码",
        async () =>
          showSecret(
            "情侣邀请码",
            "请私下交给两人中的一位，在登录页选择注册。",
            (await api("ticket", {})).code,
          ),
        "light",
      ),
      note("自己使用时，也请先生成邀请码，再退出管理账户注册。"),
    ),
    el(
      "article",
      "wide",
      head("账户列表"),
      note("停用的账户仍占名额。互动明细仅在对应情侣账户下展示。"),
      list,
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
