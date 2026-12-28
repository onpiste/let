import { speakableText } from "@runlet/shared";

/**
 * Reads replies aloud with the browser's own voices (no server, no key).
 * One at a time: starting another stops the first. Mirrors Speech.swift.
 */
type Listener = (speakingId: string | null) => void;

let speakingId: string | null = null;
const listeners = new Set<Listener>();

function set(id: string | null) {
  speakingId = id;
  for (const listener of listeners) listener(id);
}

export const speechSupported =
  typeof window !== "undefined" && "speechSynthesis" in window;

export function speak(id: string, markdown: string) {
  if (!speechSupported) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(speakableText(markdown));
  // The page's language picks a matching voice; the reply's own language
  // usually follows the user's.
  utterance.lang = document.documentElement.lang || navigator.language;
  const done = () => {
    if (speakingId === id) set(null);
  };
  utterance.addEventListener("end", done);
  utterance.addEventListener("error", done);
  set(id);
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (!speechSupported) return;
  window.speechSynthesis.cancel();
  set(null);
}

export function onSpeakingChange(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function currentlySpeaking() {
  return speakingId;
}
