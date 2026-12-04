"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SpeakState = "idle" | "speaking" | "no-voice" | "unsupported";

/** Tách văn bản thành câu ngắn (≤ 160 ký tự) để tránh giới hạn độ dài utterance trên một số máy. */
export function splitSentences(text: string, max = 160): string[] {
  const parts = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?;:…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (p.length <= max) {
      out.push(p);
      continue;
    }
    let rest = p;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(",", max) > 40 ? rest.lastIndexOf(",", max) + 1 : rest.lastIndexOf(" ", max);
      const at = cut > 0 ? cut : max;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

function pickVietnamese(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return voices.find((v) => v.lang.toLowerCase().startsWith("vi")) ?? null;
}

/**
 * Đọc to bằng Web Speech API, giọng có lang bắt đầu bằng "vi".
 * Không có giọng Việt → phát mp3 dự phòng (nếu có `fallbackAudio`) hoặc trả state "no-voice".
 */
export function useSpeak() {
  const [state, setState] = useState<SpeakState>("idle");
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setState("unsupported");
      return;
    }
    const load = () => {
      voiceRef.current = pickVietnamese(window.speechSynthesis.getVoices());
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    audioRef.current?.pause();
    setState("idle");
  }, []);

  const playFallback = useCallback(async (src?: string): Promise<boolean> => {
    if (!src) return false;
    try {
      const head = await fetch(src, { method: "HEAD" });
      if (!head.ok) return false;
      const audio = new Audio(src);
      audioRef.current = audio;
      audio.onended = () => setState("idle");
      await audio.play();
      setState("speaking");
      return true;
    } catch {
      return false;
    }
  }, []);

  const speak = useCallback(
    async (text: string, fallbackAudio?: string) => {
      stop();
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (!(await playFallback(fallbackAudio))) setState("unsupported");
        return;
      }
      if (!voiceRef.current) voiceRef.current = pickVietnamese(window.speechSynthesis.getVoices());
      const voice = voiceRef.current;
      if (!voice) {
        if (!(await playFallback(fallbackAudio))) setState("no-voice");
        return;
      }
      const sentences = splitSentences(text);
      setState("speaking");
      sentences.forEach((s, i) => {
        const u = new SpeechSynthesisUtterance(s);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.9;
        if (i === sentences.length - 1) u.onend = () => setState("idle");
        u.onerror = () => setState("idle");
        window.speechSynthesis.speak(u);
      });
    },
    [playFallback, stop],
  );

  return { state, speak, stop };
}
