// 每个画布按需播放内置草莓裤待机，解码失败或不支持透明通道时交回图集。
import type { LocalPet } from "./artwork";

declare const BERRY_IDLE_URL: string;

export function berryIdle(p: LocalPet) {
  return (
    p.skin === "citrus" &&
    (p.outfit ?? "berry") === "berry" &&
    !p.tracks &&
    !p.atlas &&
    !p.bindings?.idle
  );
}

export class IdleVideo {
  private visibility = () => {
    if (document.hidden) this.frame(false);
  };
  private video?: HTMLVideoElement;
  private ready = false;
  private failed = false;
  private playing = false;

  constructor(
    private url = typeof BERRY_IDLE_URL === "string" ? BERRY_IDLE_URL : "",
  ) {}

  frame(active: boolean) {
    if (!active || !this.url || this.failed) {
      if (this.playing) this.video?.pause();
      this.playing = false;
      return;
    }
    if (!this.video) {
      const video = (this.video = document.createElement("video"));
      document.addEventListener("visibilitychange", this.visibility);
      video.muted = video.loop = video.playsInline = true;
      video.onerror = () => this.fail();
      video.onloadeddata = () => {
        // 部分解码器会将 Alpha 丢弃。首帧左上角应透明，中央应为不透明口鼻。
        const probe = document.createElement("canvas");
        probe.width = 2;
        probe.height = 1;
        const c = probe.getContext("2d");
        if (!c) return this.fail();
        c.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
        c.drawImage(
          video,
          video.videoWidth / 2,
          video.videoHeight / 2,
          1,
          1,
          1,
          0,
          1,
          1,
        );
        const data = c.getImageData(0, 0, 2, 1).data;
        if (data[3] > 4 || data[7] < 240) return this.fail();
        this.ready = true;
      };
      video.src = this.url;
    }
    const video = this.video;
    if (!this.playing) {
      this.playing = true;
      void video.play().catch((err) => {
        if (err.name !== "AbortError" && this.video === video) this.fail();
      });
    }
    if (this.ready && video.readyState >= 2) return video;
  }

  private fail() {
    this.failed = true;
    this.dispose();
  }

  dispose() {
    const video = this.video;
    if (!video) return;
    this.video = undefined;
    document.removeEventListener("visibilitychange", this.visibility);
    this.playing = this.ready = false;
    video.onerror = video.onloadeddata = null;
    video.pause();
    video.removeAttribute("src");
    video.load();
  }
}
