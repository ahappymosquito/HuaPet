// 为构建、测试和离屏预览组装原画与补帧图集，准备换格和配色画布。
import { createCanvas, loadImage } from "@napi-rs/canvas";
import {
  frameSize,
  frameCount,
  originalFrames,
  columns,
  prepareTransition,
} from "../apps/desktop/companion";
import { outfits } from "../apps/desktop/artwork";
import { appendPoses } from "./poses";
export async function costume() {
  prepareTransition(
    () => createCanvas(frameSize, frameSize) as unknown as HTMLCanvasElement,
  );
  const img = await loadImage("apps/desktop/art/frames.png");
  if (
    img.width !== frameSize * columns * (outfits.length + 1) ||
    img.height !== (frameSize * originalFrames) / columns
  )
    throw Error("内置动作图集尺寸错误");
  const sheet = createCanvas(img.width, (frameSize * frameCount) / columns);
  sheet.getContext("2d").drawImage(img, 0, 0);
  appendPoses(sheet);
  return sheet;
}
