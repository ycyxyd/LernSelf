import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { isNative } from "./native";

/** Aussprache über die Sprachausgabe von Handy oder Browser, ohne Online-Dienst. Bevorzugt britisches Englisch. */

let voice: SpeechSynthesisVoice | null = null;
let voiceLang = "en-GB";

function webSpeech(): SpeechSynthesis | null {
  try {
    return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  } catch {
    return null;
  }
}

function pickVoice(s: SpeechSynthesis, lang = voiceLang) {
  const vs = s.getVoices();
  const re = new RegExp(lang.replace("-", "[-_]"), "i");
  voiceLang = lang;
  voice =
    vs.find((v) => re.test(v.lang) && v.localService) ||
    vs.find((v) => re.test(v.lang)) ||
    vs.find((v) => /^en/i.test(v.lang) && v.localService) ||
    vs.find((v) => /^en/i.test(v.lang)) ||
    null;
}

export function canSpeak(): boolean {
  return isNative || !!webSpeech();
}

export async function speak(text: string, lang = "en-GB"): Promise<void> {
  if (!text) return;
  if (isNative) {
    try {
      await TextToSpeech.stop();
      await TextToSpeech.speak({ text, lang, rate: 0.9, pitch: 1, volume: 1, category: "playback" });
    } catch {
      /* ohne englische Stimme auf dem Gerät einfach nichts tun */
    }
    return;
  }
  const s = webSpeech();
  if (!s) return;
  try {
    s.cancel();
    if (!voice || voiceLang !== lang) pickVoice(s, lang);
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
