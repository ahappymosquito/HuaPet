// 选择草莓裤待机与任务短片，按需解码、交接首帧，保留自定义动作与图集回退。
import type { LocalPet, Slot } from "./artwork";

type Movie = "idle" | "running" | "waiting" | "input" | "review";
declare const BERRY_MOVIES: Record<Movie, string>;
const urls = typeof BERRY_MOVIES === "undefined" ? undefined : BERRY_MOVIES;

export function berryMovie(
  p: LocalPet,
  slot?: Slot,
  question = false,
): Movie | undefined {
  if (
    !slot ||
    p.skin !== "citrus" ||
    (p.outfit ?? "berry") !== "berry" ||
    p.tracks ||
    p.atlas ||
    p.bindings?.[slot]
  )
    return;
  if (slot === "waiting") return question ? "input" : "waiting";
  if (slot === "idle" || slot === "running" || slot === "review") return slot;
}

export class VideoClip {
  private visibility = () => {
    if (document.hidden) this.frame(false);
  };
  private video?: HTMLVideoElement;
  private ready = false;
  failed = false;
  private playing = false;

  constructor(
    private url: string,
    private loop = true,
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
      video.muted = video.playsInline = true;
      video.loop = this.loop;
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
      void video.play().catch(() => {
        if (this.playing && this.video === video && video.paused) this.fail();
      });
    }
    if (this.ready && video.readyState >= 2) return video;
  }

  private fail() {
    this.failed = true;
    this.dispose();
  }

  restart() {
    if (this.video && this.ready) {
      this.video.currentTime = 0;
      this.playing = false;
    }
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

// 只保留当前解码器。新片首帧可用前短暂保留上个姿势，避免闪回旧图集。
export class CompanionVideo {
  private key?: Movie;
  private clip?: VideoClip;
  private still?: HTMLCanvasElement;
  private last?: HTMLVideoElement;
  private unavailable = new Set<Movie>();
  constructor(private sources = urls) {}

  restart() {
    this.clip?.restart();
  }

  frame(key?: Movie, preview = false) {
    if (!this.sources) return;
    if (key !== this.key) {
      if (key && this.last && this.last.readyState >= 2) {
        const still = (this.still = document.createElement("canvas"));
        still.width = still.height = this.last.videoWidth;
        still.getContext("2d")!.drawImage(this.last, 0, 0);
      } else this.still = undefined;
      this.clip?.dispose();
      this.clip = undefined;
      this.last = undefined;
      this.key = key;
      if (key && !this.unavailable.has(key)) {
        this.clip = new VideoClip(this.sources[key], preview || key === "idle");
      }
    }
    if (!key || !this.clip) return;
    if (this.clip.failed) {
      this.unavailable.add(key);
      this.still = undefined;
      return;
    }
    this.last = this.clip.frame(true);
    if (this.last) this.still = undefined;
    return this.last ?? this.still;
  }
  dispose() {
    this.frame(undefined);
  }
}
