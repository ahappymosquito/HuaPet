// 比较当前工作树与上一个可达的正式版本，确定最低安全构建范围和唯一附件清单。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { newer, windowsTarget, linuxTarget } from "../apps/desktop/upgrade";

export const modes = ["patch", "relay", "full"] as const;
export type Mode = (typeof modes)[number];
export const git = (...args: string[]) =>
  execFileSync("git", args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 90000,
    maxBuffer: 16 * 1024 * 1024,
  }).trimEnd();
const stable = /^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function previousTag(tags: string[], version: string) {
  return tags
    .filter((tag) => stable.test(tag) && tag !== "v" + version)
    .sort((a, b) => (newer(a.slice(1), b.slice(1)) ? -1 : 1))[0];
}

export function assets(version: string, mode: Mode) {
  return [
    windowsTarget.packageName,
    linuxTarget.packageName,
    ...(mode === "full"
      ? [
          `HuaPet-Setup-x64-${version}.exe`,
          `HuaPet-win32-x64-${version}.zip`,
          `HuaPet-linux-x64-${version}.tar.gz`,
        ]
      : []),
    ...(mode !== "patch"
      ? [
          `HuaPet-Relay-linux-x64-${version}.tar.gz`,
          `HuaPet-Relay-win32-x64-${version}.zip`,
          "install.sh",
          "install.ps1",
        ]
      : []),
    "SHA256SUMS",
  ];
}

function normalise(text: string) {
  const data = JSON.parse(text);
  delete data.version;
  if (data.packages?.[""]) delete data.packages[""].version;
  if (data.scripts)
    for (const task of Object.keys(data.scripts))
      if (/^release(:|$)/.test(task)) delete data.scripts[task];
  return data;
}
export function classify(
  path: string,
  previous?: string,
  current?: string,
): Mode {
  if (path === "package.json" || path === "package-lock.json") {
    return previous &&
      current &&
      isDeepStrictEqual(normalise(previous), normalise(current))
      ? "patch"
      : "full";
  }
  if (
    /^apps\/desktop\/(boot|upgrade|updates|github-release)\.ts$/.test(path) ||
    path === "deploy/desktop.nsi"
  )
    return "full";
  if (
    path === "scripts/selfhost.mjs" ||
    /^(apps\/relay|packages|deploy)\//.test(path)
  )
    return "relay";
  if (
    path === "scripts/release-updates.mjs" ||
    /^apps\/desktop\/.+\.(ts|tsx|css|html|png)$/.test(path) ||
    path === "apps/hook/HuaPetHook.cs"
  )
    return "patch";
  if (/^(tests|docs)\/|^[^/]+\.md$|^scripts\/release(-[\w-]+)?\.ts$/.test(path))
    return "patch";
  // 新的构建入口、原生资源和无法识别的变更一律保守处理。
  return "full";
}

export function plan(
  version: string,
  base: string | undefined,
  files: string[],
  minimum: Mode,
  read: (path: string) => [string, string] = () => ["", ""],
) {
  if (!stable.test("v" + version)) throw Error("发布版本号无效");
  let mode = minimum;
  const reasons: string[] = [];
  const raise = (next: Mode, why: string) => {
    if (modes.indexOf(next) > modes.indexOf(mode)) mode = next;
    if (next !== "patch") reasons.push(next + " · " + why);
  };
  if (!base) raise("full", "无可达的正式版本标签");
  else if (!stable.test(base) || !newer(version, base.slice(1)))
    throw Error("版本号必须高于基线 " + base);
  else if (
    version.split(".").slice(0, 2).join(".") !==
    base.slice(1).split(".").slice(0, 2).join(".")
  )
    raise("full", "主版本或次版本变化");
  for (const path of files) {
    const pair =
      base && (path === "package.json" || path === "package-lock.json")
        ? read(path)
        : undefined;
    raise(classify(path, pair?.[0], pair?.[1]), path);
  }
  return {
    version,
    base,
    mode,
    reasons,
    files: assets(version, mode),
    loopback:
      mode !== "patch" ||
      files.some((f) =>
        /^apps\/desktop\/(sync|journey|local|model|main|portal)\.ts$/.test(f),
      ),
  };
}

export function inspect(minimum: Mode) {
  const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));
  const { version } = json("package.json"),
    lock = json("package-lock.json");
  if (version !== lock.version || version !== lock.packages[""].version)
    throw Error("项目版本和锁文件不一致");
  const tags = git("tag", "--merged", "HEAD", "--list", "v*").split("\n");
  const base = previousTag(tags, version);
  const files = base
    ? [
        git(
          "-c",
          "core.safecrlf=false",
          "diff",
          "--no-renames",
          "--name-only",
          "-z",
          base,
          "--",
        ),
        git("ls-files", "--others", "--exclude-standard", "-z"),
      ]
        .join("\0")
        .split("\0")
        .filter(Boolean)
    : [];
  return plan(version, base, files, minimum, (file) => [
    git("show", base + ":" + file),
    readFileSync(file, "utf8"),
  ]);
}
