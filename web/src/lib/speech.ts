import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { isNative } from "./native";

/** 单词发音：用手机或浏览器自带的语音合成，不调用任何在线接口。 */

let voice: SpeechSynthesisVoice | null = null;

function webSpeech(): SpeechSynthesis | null {
  try {
    return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  } catch {
    return null;
  }
}

function pickVoice(s: SpeechSynthesis) {
  const vs = s.getVoices();
  voice =
    vs.find((v) => /en[-_]US/i.test(v.lang) && v.localService) ||
    vs.find((v) => /en[-_]US/i.test(v.lang)) ||
    vs.find((v) => /^en/i.test(v.lang)) ||
    null;
}

export function canSpeak(): boolean {
  return isNative || !!webSpeech();
}

export async function speak(text: string, lang = "en-US"): Promise<void> {
  if (!text) return;
  if (isNative) {
    try {
      await TextToSpeech.stop();
      await TextToSpeech.speak({ text, lang, rate: 0.9, pitch: 1, volume: 1, category: "playback" });
    } catch {
      /* 设备没有英语语音包时静默失败 */
    }
    return;
  }
  const s = webSpeech();
  if (!s) return;
  try {
    s.cancel();
    if (!voice) pickVoice(s);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.9;
    if (voice) u.voice = voice;
    s.speak(u);
  } catch {
    /* 忽略 */
  }
}

const s = webSpeech();
if (s && typeof s.addEventListener === "function") {
  s.addEventListener("voiceschanged", () => pickVoice(s));
}
