// 在本机解码并清洗舞台背景、用户图集与动作横条，不扩展中转数据格式。
import sharp from "sharp";
import { builtin, maxFile } from "../../packages/protocol";
import { rows, type LocalPet, type Slot } from "./artwork";
const bad = () => Error("请提供 10 MiB 内的单页透明 PNG 或 WebP");
export async function importBackdrop(data: Buffer) {
  if (data.length > maxFile) throw Error("背景图片不能超过 10 MiB");
  try {
    const image = sharp(data, {
      limitInputPixels: 32000000,
      failOn: "warning",
    }).timeout({ seconds: 5 });
    const meta = await image.metadata();
    if (
      !["png", "jpeg", "webp"].includes(meta.format) ||
      (meta.pages ?? 1) !== 1
    )
      throw Error();
    const clean = await image
      .autoOrient()
      .resize(1760, 880, { fit: "cover" })
      .flatten({ background: "#191831" })
      .webp({ quality: 88 })
      .toBuffer();
    return clean.toString("base64");
  } catch {
    throw Error("请选择有效的 JPG、PNG 或 WebP 静态背景图，最多 3200 万像素");
  }
}
async function source(data: Buffer) {
  if (data.length > maxFile) throw bad();
  const image = sharp(data, {
    limitInputPixels: 8000000,
    failOn: "warning",
  }).timeout({ seconds: 5 });
  const m = await image.metadata();
  if (
    !["png", "webp"].includes(m.format) ||
    !m.hasAlpha ||
    m.width > 4096 ||
    m.height > 4096 ||
    (m.pages ?? 1) !== 1
  )
    throw bad();
  return { image, width: m.width, height: m.height };
}
function budget(p: LocalPet) {
  const images = [
    p.atlas,
    ...Object.values(p.bindings ?? {}),
    ...Object.values(p.tracks ?? {}),
  ];
  if (
    images.reduce(
      (n, v) => n + (v ? Buffer.byteLength(v.image, "base64") : 0),
      0,
    ) > maxFile
  )
    throw Error("清洗后素材合计超过 10 MiB");
  return p;
}
export async function importAtlas(data: Buffer): Promise<LocalPet> {
  const { image, width, height } = await source(data);
  if (width !== 1536 || ![1872, 2288].includes(height))
    throw Error("图集尺寸应为 1536 × 1872 或 1536 × 2288");
  const pixels = await image
    .clone()
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer();
  for (let r = 0; r < height / 208; r++)
    for (let col = 0; col < 8; col++) {
      let visible = false,
        clear = false;
      for (let y = 0; y < 208 && !(visible && clear); y++) {
        let i = 4 * ((r * 208 + y) * width + col * 192) + 3;
        for (let x = 0; x < 192; x++, i += 4) {
          if (pixels[i]) visible = true;
          else clear = true;
          if (visible && clear) break;
        }
      }
      const used = col < (rows[r]?.length ?? 8);
      if (used ? !visible || !clear : visible)
        throw Error(
          "第 " +
            (r + 1) +
            " 行第 " +
            (col + 1) +
            " 格" +
            (used ? "需有角色和透明背景" : "应全透明"),
        );
    }
  const thumb = await image
    .clone()
    .extract({ left: 0, top: 0, width: 192, height: 208 })
    .png()
    .toBuffer();
  const clean = await image.webp({ lossless: true }).toBuffer();
  return budget({
    ...builtin("fox"),
    displayName: "新伙伴",
    skin: "custom",
    tracks: { idle: { frames: 1, fps: 1, image: thumb.toString("base64") } },
    atlas: {
      version: height === 1872 ? 1 : 2,
      image: clean.toString("base64"),
    },
  });
}
export async function bindStrip(
  p: LocalPet,
  slot: Slot,
  data: Buffer,
  frames: number,
  fps: number,
) {
  const { image, width, height } = await source(data);
  if (
    !Number.isInteger(frames) ||
    frames < 1 ||
    frames > 32 ||
    !(fps > 0 && fps <= 24) ||
    width % frames
  )
    throw Error("请检查横条宽度、帧数与帧率");
  const alpha = await image.clone().extractChannel("alpha").raw().toBuffer();
  const frameWidth = width / frames;
  for (let frame = 0; frame < frames; frame++) {
    let clear = false,
      visible = false;
    for (let y = 0; y < height && !(visible && clear); y++) {
      const start = y * width + frame * frameWidth;
      for (let x = start; x < start + frameWidth; x++) {
        if (alpha[x]) visible = true;
        else clear = true;
        if (visible && clear) break;
      }
    }
    if (!visible || !clear)
      throw Error("横条第 " + (frame + 1) + " 帧需要有角色和透明背景");
  }
  const clean = await image.png().toBuffer();
  return budget({
    ...p,
    bindings: {
      ...p.bindings,
      [slot]: { image: clean.toString("base64"), frames, fps },
    },
  });
}
