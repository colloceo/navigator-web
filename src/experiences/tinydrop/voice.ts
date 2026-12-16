import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { storage } from '../../utils/storage';

/**
 * Read-aloud for the driver: the next stop, arrivals and handovers, spoken so eyes stay on the road.
 * Off until the driver turns it on (saved per driver on this phone). Turning it on speaks a test line,
 * which also unlocks speech on iOS, where speaking needs a tap first.
 */

const EVENT = 'tinydrop-voice-change';
const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

let voice: SpeechSynthesisVoice | null = null;
function pickVoice() {
  if (!supported) return null;
  const voices = window.speechSynthesis.getVoices();
  const english = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  voice = english.find((v) => /en[-_]ke/i.test(v.lang)) ?? english.find((v) => /en[-_]gb/i.test(v.lang)) ?? english[0] ?? null;
  return voice;
}
if (supported) {
  pickVoice();
  window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

const keyFor = (driverId?: string | null) => `td_voice:${driverId ?? 'anon'}`;

export function voiceEnabled(driverId?: string | null) {
  return supported && storage.getString(keyFor(driverId)) === '1';
}

/** Speak now. `interrupt` drops whatever is still being read (for prompts that are only useful now). */
export function speak(text: string, { interrupt = false } = {}) {
  if (!supported || !text) return;
  const synth = window.speechSynthesis;
  if (interrupt) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = voice ?? pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-GB';
  u.rate = 0.95;
  synth.speak(u);
}

export function useVoice() {
  const { driver } = useAuth();
  const driverId = driver?.id ?? null;
  const [enabled, setState] = useState(() => voiceEnabled(driverId));

  useEffect(() => {
    setState(voiceEnabled(driverId));
    const sync = () => setState(voiceEnabled(driverId));
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, [driverId]);

  const setEnabled = useCallback(
    (on: boolean) => {
      storage.setString(keyFor(driverId), on ? '1' : '0');
      window.dispatchEvent(new Event(EVENT));
      if (on) speak('Read aloud is on. I will read the next stop and each handover.', { interrupt: true });
      else if (supported) window.speechSynthesis.cancel();
    },
    [driverId]
  );

  /** Speaks only when the driver turned read-aloud on. */
  const say = useCallback(
    (text: string, opts?: { interrupt?: boolean }) => {
      if (voiceEnabled(driverId)) speak(text, opts);
    },
    [driverId]
  );

  return { supported, enabled, setEnabled, say };
}

/** "Amani", "Amani and Zawadi", "Amani, Zawadi and Baraka". */
export function spokenList(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
