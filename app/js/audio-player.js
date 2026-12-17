/**
 * Kursi Arabisht — Riprodhuesi i Audios Arabisht (Studio Audio + Fallback Web Speech)
 * ---------------------------------------------------------------------------
 * - Luan MP3/WAV me shpejtësi 1.0x ose 0.75x duke ruajtur tonin natyral.
 * - Njofton gjendjen e riprodhimit (wordId, rate) për animacionin e butonave
 *   dhe shkëlqimin e butë të tekstit arabisht (.is-speaking).
 */

import { buildSpokenArabicText } from "./format-arabic.js";

let activeAudio = null;
let playingId = null;
let playingRate = null;
const listeners = new Set();

function notifyState() {
  const snapshot = { wordId: playingId, rate: playingRate };
  for (const fn of listeners) {
    try {
      fn(snapshot);
    } catch {
      // ignore
    }
  }
}

export function onAudioStateChange(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function stopAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  const changed = playingId !== null || playingRate !== null;
  playingId = null;
  playingRate = null;
  if (changed) notifyState();
}

function speakWithBrowserFallback(word, rate = 1.0) {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      playingId = null;
      playingRate = null;
      notifyState();
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const spoken = buildSpokenArabicText(word.arabisht);
      const utterance = new SpeechSynthesisUtterance(spoken);
      utterance.lang = "ar-SA";
      utterance.rate = rate < 1 ? 0.72 : 0.92;

      const voices = window.speechSynthesis.getVoices() || [];
      const arVoice =
        voices.find((v) => v.lang?.toLowerCase().startsWith("ar-sa")) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith("ar"));
      if (arVoice) {
        utterance.voice = arVoice;
      }

      utterance.onend = () => {
        playingId = null;
        playingRate = null;
        notifyState();
        resolve(true);
      };
      utterance.onerror = () => {
        playingId = null;
        playingRate = null;
        notifyState();
        resolve(false);
      };

      playingId = word.id;
      playingRate = rate;
      notifyState();
      window.speechSynthesis.speak(utterance);
    } catch {
      playingId = null;
      playingRate = null;
      notifyState();
      resolve(false);
    }
  });
}

/**
 * Luan shqiptimin e një fjale me shpejtësi 1.0 (normale) ose 0.75 (ngadalë).
 */
export function playWordAudio(word, { rate = 1.0 } = {}) {
  if (!word) return Promise.resolve(false);
  stopAudio();

  if (word.audioUrl) {
    return new Promise((resolve) => {
      const audio = new Audio(word.audioUrl);
      audio.preload = "auto";
      audio.playbackRate = rate;
      if ("preservesPitch" in audio) audio.preservesPitch = true;
      if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
      if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = true;

      activeAudio = audio;
      playingId = word.id;
      playingRate = rate;
      notifyState();

      audio.onended = () => {
        if (activeAudio === audio) {
          activeAudio = null;
          playingId = null;
          playingRate = null;
          notifyState();
        }
        resolve(true);
      };

      audio.onerror = () => {
        if (activeAudio === audio) {
          activeAudio = null;
          playingId = null;
          playingRate = null;
        }
        speakWithBrowserFallback(word, rate).then(resolve);
      };

      audio.play().catch(() => {
        if (activeAudio === audio) {
          activeAudio = null;
          playingId = null;
          playingRate = null;
        }
        speakWithBrowserFallback(word, rate).then(resolve);
      });
    });
  }

  return speakWithBrowserFallback(word, rate);
}

export function getPlayingWordId() {
  return playingId;
}

export function getPlayingRate() {
  return playingRate;
}
