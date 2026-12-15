// 限制归档展开和解码资源，重编码每条轨道，丢弃用户文件名和元数据。
import sharp from "sharp";
import yauzl from "yauzl";
import { z } from "zod";
import { builtin, maxFile, pet, tracks, type Pet } from "./protocol";

function requireValid(value: unknown): asserts value {
  if (!value) throw Error("图片或宠物包不符合规格");
}
const expanded = 24 * 1024 * 1024;
export async function normalize(input: unknown, trim = false): Promise<Pet> {
  const p = pet.parse(input);
  if (!p.tracks) return p;
  let bytes = 0,
    output = 0;
  for (const t of Object.values(p.tracks)) {
    if (!t) continue;
    const buf = Buffer.from(t.image, "base64");
    bytes += buf.length;
    requireValid(bytes <= maxFile && buf.toString("base64") === t.image);
    const image = sharp(buf, {
      limitInputPixels: 8000000,
      failOn: "warning",
    }).timeout({ seconds: 5 });
    const m = await image.metadata();
    requireValid(
      ["png", "webp"].includes(m.format) &&
        m.width <= 4096 &&
        m.height <= 4096 &&
        (m.pages ?? 1) === 1 &&
        m.width % t.frames === 0,
    );
    if (trim)
      image.ensureAlpha().trim({ background: "#00000000", threshold: 1 });
    const clean = await image.png({ compressionLevel: 6 }).toBuffer();
    output += clean.length;
    requireValid(output <= maxFile);
    t.image = clean.toString("base64");
  }
  return p;
}

const safePath = /^(?:[\w-]+\/)*[\w-]+\.(?:png|webp)$/;
async function unzip(data: Buffer) {
  const zip = await new Promise<yauzl.ZipFile>((resolve, reject) =>
    yauzl.fromBuffer(
      data,
      { lazyEntries: true, strictFileNames: true },
      (e, f) => (e ? reject(e) : resolve(f)),
    ),
  );
  try {
    requireValid(zip.entryCount <= 32);
    const files = new Map<string, Buffer>(),
      names = new Set<string>();
    let size = 0;
    zip.on("error", () => {});
    for (let i = 0; i < zip.entryCount; i++) {
      const entry = await new Promise<yauzl.Entry>((resolve, reject) => {
        zip.once("error", reject);
        zip.once("entry", (e) => {
          zip.removeListener("error", reject);
          resolve(e);
        });
        zip.readEntry();
      });
      const name = entry.fileName;
      const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
      requireValid(
        (mode === 0 || mode === 0x8000) &&
          !entry.isEncrypted() &&
          (name === "manifest.json" || safePath.test(name)) &&
          !names.has(name.toLowerCase()) &&
          size + entry.uncompressedSize <= expanded,
      );
      names.add(name.toLowerCase());
      const stream = await new Promise<NodeJS.ReadableStream>(
        (resolve, reject) =>
          zip.openReadStream(entry, (e, s) => (e ? reject(e) : resolve(s))),
      );
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        size += chunk.length;
        requireValid(size <= expanded);
        chunks.push(chunk as Buffer);
      }
      files.set(name, Buffer.concat(chunks));
    }
    return files;
  } finally {
    zip.close();
  }
}

export async function importFile(data: Buffer, pack: boolean) {
  requireValid(data.length <= maxFile);
  if (!pack)
    return normalize(
      {
        ...builtin("fox"),
        skin: "custom",
        displayName: "小团子",
        anchor: { x: 0.5, y: 1 },
        tracks: { idle: { frames: 1, fps: 1, image: data.toString("base64") } },
      },
      true,
    );
  const files = await unzip(data);
  const manifest = files.get("manifest.json");
  requireValid(manifest && manifest.length <= 16384);
  const raw = JSON.parse(manifest.toString("utf8"));
  const list = tracks.parse(raw.tracks);
  const used = new Set<string>();
  for (const t of Object.values(list)) {
    if (!t) continue;
    const buf = files.get(t.image);
    requireValid(safePath.test(t.image) && buf);
    used.add(t.image);
    t.image = buf.toString("base64");
  }
  requireValid(used.size + 1 === files.size);
  return normalize({ ...raw, skin: "custom", tracks: list });
}
