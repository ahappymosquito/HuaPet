// 离线将原创透明 VP9 短片抽帧为横向 PNG 轨道，按桌宠导入规则复验后写出新包。
import { spawnSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { ZipFile } from "yazl";
import { importFile } from "../packages/petpack";
import { maxFile, petName } from "../packages/protocol";

const names = ["idle", "walk", "wave", "happy"] as const;
function run(tool: "ffmpeg" | "ffprobe", args: string[], input: Buffer) {
  const result = spawnSync(
    tool,
    ["-v", "error", "-protocol_whitelist", "pipe", "-f", "matroska", ...args],
    { input, timeout: 15000, maxBuffer: 12 * 1024 ** 2, windowsHide: true },
  );
  // ffprobe 读完头信息会提前关闭输入管道，大文件在 Windows 上可能同时返回 EOF 和退出码 0。
  if (result.status !== 0)
    throw Error(`${tool} 无法读取短片，请检查工具、VP9 支持和文件格式`);
  return result.stdout;
}

async function strip(file: string) {
  if (!/\.webm$/i.test(file) || statSync(file).size > maxFile)
    throw Error("每段 WebM 不能超过 10 MiB");
  const input = readFileSync(file);
  const meta = JSON.parse(
    run(
      "ffprobe",
      [
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=codec_name,width,height:stream_tags=alpha_mode:format=duration",
        "-of",
        "json",
        "pipe:0",
      ],
      input,
    ).toString(),
  );
  const video = meta.streams?.[0];
  const ms = Math.round(Number(meta.format?.duration) * 1000);
  if (
    video?.codec_name !== "vp9" ||
    Number(video.tags?.alpha_mode ?? video.tags?.ALPHA_MODE) !== 1 ||
    !(ms > 0 && ms <= 8000) ||
    !(video.width > 0 && video.height > 0) ||
    Math.max(video.width, video.height) > 4096 ||
    video.width * video.height > 8000000
  )
    throw Error(
      "请使用含透明通道、标明时长且不超过 8 秒的 VP9 WebM，最长边 4096，最多 800 万像素",
    );
  // 先按时长分配帧数，再按整条轨道的宽度预算等比例缩小每帧。
  const count = Math.min(24, Math.max(1, Math.floor((ms * 12) / 1000)));
  const scale = Math.min(1, 4096 / count / video.width, 384 / video.height);
  const width = Math.max(1, Math.floor(video.width * scale));
  const height = Math.max(1, Math.floor(video.height * scale));
  const data = run(
    "ffmpeg",
    [
      "-threads",
      "1",
      "-max_pixels",
      "8000000",
      "-c:v",
      "libvpx-vp9",
      "-i",
      "pipe:0",
      "-map",
      "0:v:0",
      "-an",
      "-frames:v",
      String(count),
      "-vf",
      `fps=${count * 1000}/${ms},scale=${width}:${height}:flags=lanczos`,
      "-pix_fmt",
      "rgba",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    input,
  );
  const length = width * height * 4;
  const frames = data.length / length;
  if (
    !Number.isInteger(frames) ||
    frames < 1 ||
    frames > count ||
    (frames * 1000) / ms > 24
  )
    throw Error("无法提取完整帧，请检查时长与帧率");
  let transparent = false,
    visible = false;
  const pixels = Buffer.alloc(data.length);
  for (let i = 0; i < frames; i++) {
    for (let y = 0; y < height; y++) {
      const offset = i * length + y * width * 4;
      data.copy(
        pixels,
        (y * frames + i) * width * 4,
        offset,
        offset + width * 4,
      );
    }
  }
  for (let i = 3; i < pixels.length; i += 4) {
    transparent ||= pixels[i] < 16;
    visible ||= pixels[i] > 60;
  }
  if (!transparent || !visible) throw Error("短片需同时包含透明背景和可见角色");
  const png = await sharp(pixels, {
    raw: { width: width * frames, height, channels: 4 },
  })
    .png()
    .toBuffer();
  return { png, frames, fps: (frames * 1000) / ms };
}

export async function convert(
  output: string,
  displayName: string,
  ...clips: string[]
) {
  if (
    !/\.petpack$/i.test(output) ||
    !petName.safeParse(displayName).success ||
    !clips[0] ||
    clips[0] === "-" ||
    clips.length > names.length
  )
    throw Error(
      "用法：npm run webm -- 输出.petpack 名字 idle.webm [walk.webm] [wave.webm] [happy.webm]，可选轨道用 - 跳过",
    );
  const zip = new ZipFile();
  const tracks: Record<string, { frames: number; fps: number; image: string }> =
    {};
  let total = 0;
  for (const [i, file] of clips.entries()) {
    if (file === "-") continue;
    const { png, frames, fps } = await strip(file);
    total += png.length;
    if (total > maxFile) throw Error("图片合计超过 10 MiB，请缩短或缩小短片");
    const name = names[i],
      image = name + ".png";
    tracks[name] = { frames, fps, image };
    zip.addBuffer(png, image);
  }
  zip.addBuffer(
    Buffer.from(
      JSON.stringify({
        schemaVersion: 1,
        displayName,
        anchor: { x: 0.5, y: 0.94 },
        tracks,
      }),
    ),
    "manifest.json",
  );
  zip.end();
  const chunks: Buffer[] = [];
  for await (const part of zip.outputStream) chunks.push(Buffer.from(part));
  const bytes = Buffer.concat(chunks);
  await importFile(bytes, true);
  writeFileSync(output, bytes, { flag: "wx" });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  convert(process.argv[2], process.argv[3], ...process.argv.slice(4))
    .then(() => console.log("已创建宠物包，可在「装扮」中导入。"))
    .catch((e) => {
      console.error(
        e.code === "EEXIST" ? "目标已存在，请换一个文件名" : e.message,
      );
      process.exitCode = 1;
    });
}
