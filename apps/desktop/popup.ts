// 菜单打开期间临时允许舞台获得焦点，失焦、隐藏和原生菜单关闭共用一次清理。
import type { BrowserWindow, Menu } from "electron";

export function showPopup(
  stage: BrowserWindow,
  menu: Pick<Menu, "popup" | "closePopup">,
  done: () => void,
) {
  let active = true;
  const finish = () => {
    if (!active) return;
    active = false;
    stage.off("blur", dismiss);
    stage.off("hide", dismiss);
    if (!stage.isDestroyed()) stage.setFocusable(false);
    done();
  };
  function dismiss() {
    if (!active) return;
    try {
      menu.closePopup(stage);
    } finally {
      finish();
    }
  }
  try {
    stage.setFocusable(true);
    stage.focus();
    stage.once("blur", dismiss);
    stage.once("hide", dismiss);
    menu.popup({ window: stage, callback: finish });
  } catch (error) {
    finish();
    throw error;
  }
}
