// 编排本机版本检查、测试、分级构建和附件校验；显式请求时才推送 GitHub。
import { execFileSync } from "node:child_process";
import { collect } from "./release-artifacts";
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs, isDeepStrictEqual } from "node:util";
import { git, inspect, modes, type Mode } from "./release-plan";
import { publish } from "./release-github";

function timed<T>(label: string, run: () => T) {
  const start = performance.now();
  console.log("\n▶", label);
  try {
    return run();
  } finally {
    console.log(label, ((performance.now() - start) / 1000).toFixed(1) + "s");
  }
}
function node(...args: string[]) {
  execFileSync(process.execPath, args, { windowsHide: true, stdio: "inherit" });
}
function npm(task: string) {
  const cli = process.env.npm_execpath;
  if (!cli) throw Error("请从 npm run release 启动");
  node(cli, "run", task);
}
function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      plan: { type: "boolean" },
      "dry-run": { type: "boolean" },
      publish: { type: "boolean" },
      resume: { type: "boolean" },
    },
  });
  const minimum = (positionals[0] ?? "patch") as Mode;
  if (positionals.length > 1 || !modes.includes(minimum))
    throw Error("可选范围为 patch、relay、full");
  const p = inspect(minimum);
  const tag = "v" + p.version;
  console.log(
    p.base ?? "首次构建",
    "→",
    tag,
    "·",
    p.mode,
    "·",
    p.loopback ? "含双端联测" : "常规测试",
  );
  for (const r of p.reasons) console.log("  " + r);
  console.log("本次附件", p.files);
  if (values.plan || values["dry-run"]) return;
  if (values.resume && !values.publish)
    throw Error("--resume 需配合 --publish");
  if (process.platform !== "win32" || process.arch !== "x64")
    throw Error("双平台发版使用 Windows x64 构建机");
  const head = git("rev-parse", "HEAD");
  const tagged = git("tag", "--list", tag);
  if (tagged && (!values.resume || git("rev-list", "-1", tag) !== head))
    throw Error("该标签已存在，请递增版本");
  const clean = !git("status", "--porcelain");
  const notes = "docs/releases/" + tag + ".md";
  if (values.publish) {
    if (!clean) throw Error("公开发布前请提交当前改动");
    git("ls-files", "--error-unmatch", notes);
    if (!readFileSync(notes, "utf8").trim()) throw Error("缺少发布说明");
  }
  const dir = join("release", "版本存档", p.version);
  const receipt = join(dir, "release.json");
  if (values.publish && !values.resume && existsSync(receipt)) {
    const last = JSON.parse(readFileSync(receipt, "utf8"));
    if (last.clean && last.head === head && last.mode === p.mode)
      throw Error(
        "已有相同提交的构建记录，请加 --resume 核对并继续，避免覆盖已上传的文件",
      );
  }
  if (!values.resume) {
    timed("类型检查", () => npm("check"));
    timed("自动化测试", () => npm("test"));
    if (p.loopback) timed("双端联测", () => npm("test:loopback"));
    if (p.mode === "full") {
      timed("Windows 便携版", () => npm("make"));
      timed("便携包验签与比对", () => npm("verify"));
      timed("Windows 安装包", () => npm("installer"));
      timed("Linux 桌面版", () => node("scripts/linux.mjs"));
    } else {
      timed("桌面程序和资源", () =>
        node(
          "scripts/build.mjs",
          "--desktop",
          ...(p.mode === "relay" ? ["--with-relay"] : []),
        ),
      );
      timed("两端签名、验签与文件比对", () =>
        node("scripts/release-updates.mjs"),
      );
    }
    if (p.mode !== "patch")
      timed("中转打包与隔离演练", () =>
        node("scripts/selfhost.mjs", "--relay-only", "--rehearse"),
      );
    if (existsSync(notes)) copyFileSync(notes, join(dir, "发布说明.md"));
  }
  const files = timed("附件清单", () => collect(dir, p.files, !!values.resume));
  const record = {
    head,
    clean,
    version: p.version,
    base: p.base ?? null,
    mode: p.mode,
    files,
  };
  if (values.resume) {
    if (!isDeepStrictEqual(record, JSON.parse(readFileSync(receipt, "utf8"))))
      throw Error("提交、模式或文件已变化，不能续传");
  } else {
    if (
      clean &&
      (git("status", "--porcelain") || git("rev-parse", "HEAD") !== head)
    )
      throw Error("构建中源码发生变化");
    writeFileSync(receipt, JSON.stringify(record, null, 2) + "\n");
  }
  console.log(
    dir,
    files.length + " 个附件",
    (files.reduce((s, f) => s + f.size, 0) / 1e6).toFixed(1) + " MB",
  );
  if (values.publish)
    timed("发布至 GitHub", () => publish(tag, p.base, dir, files, head));
  else console.log("仅完成本地构建，未推送或部署。");
  if (p.mode !== "patch")
    console.log("含中转安装包。自建服务请按 docs/self-host.md 备份并升级。");
}
try {
  timed("总耗时", main);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
