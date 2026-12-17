// 仅在显式发布时推送当前提交，恢复同一版本的 GitHub 草稿，核对全部附件后再公开。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { git } from "./release-plan";

import type { Asset } from "./release-artifacts";
type Remote = Asset & { state: string };
type Draft = {
  tagName: string;
  databaseId: number;
  isDraft: boolean;
  isPrerelease: boolean;
  body: string;
  assets: Remote[];
};
export function pending(local: Asset[], remote: Remote[]) {
  const need = new Map(local.map((a) => [a.name, a]));
  for (const item of remote) {
    const expected = need.get(item.name);
    if (
      !expected ||
      item.state !== "uploaded" ||
      item.size !== expected.size ||
      item.digest !== expected.digest
    )
      throw Error("草稿附件不一致，已停止，不覆盖 " + item.name);
    need.delete(item.name);
  }
  return [...need.values()];
}

const repo = "ahappymosquito/HuaPet";
const gh = (...args: string[]) =>
  execFileSync("gh", ["release", ...args, "--repo", repo], {
    encoding: "utf8",
    windowsHide: true,
    timeout: args[0] === "upload" ? 360000 : 45000,
    env: { ...process.env, GH_PROMPT_DISABLED: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const clean = (text: string) => text.replaceAll("\r", "").trim();

export function uploadDraft(
  tag: string,
  dir: string,
  local: Asset[],
  notes: string,
  run = gh,
) {
  const view = (): Draft =>
    JSON.parse(
      run(
        "view",
        tag,
        "--json",
        "databaseId,tagName,isDraft,isPrerelease,body,assets",
      ),
    );
  const first = view();
  const id = first.databaseId;
  const verify = (draft = view()) => {
    if (
      !id ||
      draft.databaseId !== id ||
      draft.tagName !== tag ||
      !draft.isDraft ||
      draft.isPrerelease ||
      clean(notes) !== clean(draft.body)
    )
      throw Error("版本、草稿状态或说明不一致");
    return pending(local, draft.assets);
  };
  for (const file of verify(first)) {
    console.log("上传", file.name, Math.ceil(file.size / 1024), "KiB");
    const upload = () => run("upload", tag, join(dir, file.name));
    try {
      upload();
    } catch {
      // 上传可能在服务器成功、回包时超时。仅对仍缺失的文件重试一次。
      if (verify().some((a) => a.name === file.name)) upload();
    }
  }
  if (verify().length) throw Error("附件不完整，保留草稿");
  run("edit", tag, "--draft=false", "--prerelease=false", "--latest");
  const live = view();
  if (
    live.databaseId !== id ||
    live.tagName !== tag ||
    live.isDraft ||
    live.isPrerelease ||
    pending(local, live.assets).length
  )
    throw Error("发布后元数据核验失败，请检查 GitHub");
}

export function publish(
  tag: string,
  base: string | undefined,
  dir: string,
  files: Asset[],
  head: string,
) {
  const notesFile = "docs/releases/" + tag + ".md";
  const notes = readFileSync(notesFile, "utf8");
  if (!clean(notes)) throw Error("请先编写本次发布说明");
  if (
    !/^(https:\/\/github\.com\/|git@github\.com:)ahappymosquito\/HuaPet(\.git)?$/i.test(
      git("remote", "get-url", "--push", "origin"),
    )
  )
    throw Error("origin 不是目标 HuaPet 仓库");
  const releases: { tagName: string; isDraft: boolean; isLatest: boolean }[] =
    JSON.parse(
      gh("list", "--limit", "100", "--json", "tagName,isDraft,isLatest"),
    );
  const existing = releases.find((r) => r.tagName === tag);
  if (existing && !existing.isDraft) throw Error("该版本已发布");
  if (releases.find((r) => r.isLatest)?.tagName !== base)
    throw Error("本地基线与 GitHub 最新正式版不同，请同步标签再检查");
  const ref = "refs/tags/" + tag;
  const remote = git("ls-remote", "origin", ref, ref + "^{}")
    .split("\n")
    .filter(Boolean);
  const commit = remote.find((row) => row.endsWith("^{}")) ?? remote[0];
  if (commit && commit.split("\t")[0] !== head)
    throw Error("远端标签指向其他提交");
  if (existing && !commit) throw Error("已有草稿缺少对应标签");
  if (git("rev-parse", "HEAD") !== head || git("status", "--porcelain"))
    throw Error("提交或工作树已变化，请重新构建");
  const refs = [head + ":refs/heads/main"];
  if (!commit) refs.push(head + ":" + ref);
  git("push", "--atomic", "origin", ...refs);
  if (!existing)
    gh(
      "create",
      tag,
      "--verify-tag",
      "--draft",
      "--title",
      "HuaPet " + tag,
      "--notes-file",
      notesFile,
    );
  uploadDraft(tag, dir, files, notes);
  console.log("已发布 https://github.com/" + repo + "/releases/tag/" + tag);
  git("fetch", "origin", ref + ":" + ref);
}
