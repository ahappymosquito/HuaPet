// 为构建、测试和离屏预览加载透明动作图集并准备换格和配色画布。
import { createCanvas, loadImage } from "@napi-rs/canvas";
import {
  frameSize,
  frameCount,
  columns,
  prepareTransition,
} from "../apps/desktop/companion";
import { outfits } from "../apps/desktop/artwork";
export async function costume() {
  prepareTransition(
    () => createCanvas(frameSize, frameSize) as unknown as HTMLCanvasElement,
  );
  const img = await loadImage("apps/desktop/art/frames.png");
  if (
    img.width !== frameSize * columns * (outfits.length + 1) ||
    img.height !== (frameSize * frameCount) / columns
  )
    throw Error("内置动作图集尺寸错误");
  const sheet = createCanvas(img.width, img.height);
  sheet.getContext("2d").drawImage(img, 0, 0);
  return sheet;
}
