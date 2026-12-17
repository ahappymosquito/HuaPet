// 主进程管理正式版检查、一键安装和旧版自定义更新源，共享下载锁及待重启状态。
import type { Local } from "./local";
import type { UpdateInfo } from "./model";
import { desktopTarget, fetchPackage, newer, stagePackage } from "./upgrade";
import { latestRelease, downloadRelease, type Release } from "./github-release";

export class DesktopUpdates {
  private release?: Release;
  private pending?: string;
  private progress?: number;
  private checking = false;
  private note = "";
  private restarting = false;

  constructor(
    private db: Pick<Local, "get" | "set">,
    private current: string,
    private root: string,
    private key: string,
    private publish: (info: UpdateInfo) => void,
    private restartApp: () => void,
    private request = fetch,
    private target = desktopTarget,
  ) {
    const staged = db.get<string>("upgradePending", "");
    if (staged) {
      db.set("upgradePending", "");
      this.note = newer(staged, current)
        ? "新版尚未启用，请重新检查更新。"
        : "已更新至 " + current;
    }
  }

  get state(): UpdateInfo {
    return {
      current: this.current,
      auto: this.db.get("githubAuto", true),
      source: this.db.get("upgradeSource", ""),
      customAuto: this.db.get("upgradeAuto", false),
      available: this.release?.version,
      pending: this.pending,
      checking: this.checking,
      progress: this.progress,
      note: this.note,
    };
  }

  private emit() {
    this.publish(this.state);
  }
  private get busy() {
    return this.checking || this.progress !== undefined || this.restarting;
  }
  private failure(e: unknown) {
    this.note =
      e instanceof Error && /^[一-龥]/.test(e.message)
        ? e.message
        : "更新失败，请检查网络、安装目录权限和磁盘空间后重试。";
  }

  configure(change: { source?: string; auto?: boolean; customAuto?: boolean }) {
    if (this.busy) throw Error("更新中，请稍候。");
    if (change.source !== undefined) {
      this.db.set("upgradeSource", change.source);
      this.note = "已设置自定义更新源。";
    }
    if (change.auto !== undefined) this.db.set("githubAuto", change.auto);
    if (change.customAuto !== undefined) {
      if (change.customAuto && !this.state.source)
        throw Error("请先选择更新目录或设置 HTTPS 地址");
      this.db.set("upgradeAuto", change.customAuto);
    }
    this.emit();
  }

  async automatic() {
    if (this.state.auto) await this.check();
    if (this.state.customAuto && this.state.source && !this.release)
      await this.check(true);
  }

  async check(custom = false) {
    if (this.busy || this.pending) return;
    this.checking = true;
    this.note = custom ? "正在读取自定义更新源…" : "正在检查 GitHub 正式版…";
    this.emit();
    try {
      if (custom) {
        const { source } = this.state;
        if (!source) throw Error("请先设置自定义更新源");
        const bytes = await fetchPackage(source, this.target);
        const version = stagePackage(
          this.root,
          bytes,
          this.key,
          this.current,
          this.target,
        );
        if (version) this.staged(version);
        else this.note = "自定义更新源没有更高版本。";
      } else {
        this.release = await latestRelease(
          this.current,
          this.target,
          this.request,
        );
        this.note = this.release
          ? "发现正式版 v" +
            this.release.version +
            "，更新后将自动重启 HuaPet。"
          : "已是最新正式版。";
      }
    } catch (e) {
      if (!custom) this.release = undefined;
      this.failure(e);
    } finally {
      this.checking = false;
      this.emit();
    }
  }

  private staged(version: string) {
    this.db.set("upgradePending", version);
    this.pending = version;
    this.release = undefined;
    this.note = "v" + version + " 已通过验签，重启后生效。";
  }

  async install() {
    if (this.busy || !this.release || this.pending) return;
    const release = this.release;
    this.progress = 0;
    this.note = "正在下载 v" + release.version;
    this.emit();
    try {
      const bytes = await downloadRelease(
        release,
        (n) => {
          this.progress = n;
          if (n === 100) this.note = "正在验证更新包…";
          this.emit();
        },
        this.request,
      );
      const version = stagePackage(
        this.root,
        bytes,
        this.key,
        this.current,
        this.target,
        release.version,
      );
      if (!version) throw Error("更新版本已变化，请重新检查。");
      this.staged(version);
    } catch (e) {
      this.failure(e);
      return this.note;
    } finally {
      this.progress = undefined;
      this.emit();
    }
    this.restart();
  }

  restart() {
    if (!this.pending || this.busy) return;
    this.restarting = true;
    try {
      this.restartApp();
    } catch {
      this.restarting = false;
      this.note = "请完全退出 HuaPet 后重新启动。";
      this.emit();
    }
  }
}
