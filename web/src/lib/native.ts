import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

export const isNative = Capacitor.isNativePlatform();

/** App 内的一些系统行为。网页里什么都不做。 */
export function setupNative(): void {
  if (!isNative) return;
  document.documentElement.classList.add("native");
  // Android 返回键：能后退就后退，在首页再按一次就退出
  void App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack && window.location.pathname !== "/" && window.location.pathname !== "/welcome") {
      window.history.back();
    } else {
      void App.exitApp();
    }
  });
}
