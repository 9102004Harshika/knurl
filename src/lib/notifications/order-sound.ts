const ORDER_CHIME_MP3 = "/sounds/knurl-order.mp3";

let chimeAudio: HTMLAudioElement | null = null;
let audioContext: AudioContext | null = null;

function getChimeAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!chimeAudio) {
    chimeAudio = new Audio(ORDER_CHIME_MP3);
    chimeAudio.preload = "auto";
    chimeAudio.volume = 0.88;
  }
  return chimeAudio;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  if (audioContext?.state === "closed") audioContext = null;
  if (audioContext) return audioContext;

  try {
    audioContext = new window.AudioContext();
    return audioContext;
  } catch {
    return null;
  }
}

function playFallbackChime(): void {
  const context = getAudioContext();
  if (!context || context.state === "closed") return;
  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }

  const tones: {
    frequency: number;
    delay: number;
    duration: number;
    volume: number;
    type: OscillatorType;
  }[] = [
    { frequency: 587.33, delay: 0, duration: 0.55, volume: 0.22, type: "sine" },
    { frequency: 739.99, delay: 0.09, duration: 0.55, volume: 0.18, type: "sine" },
    { frequency: 880, delay: 0.18, duration: 0.6, volume: 0.22, type: "sine" },
    { frequency: 1174.66, delay: 0.27, duration: 0.65, volume: 0.18, type: "sine" },
  ];

  for (const tone of tones) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startsAt = context.currentTime + 0.015 + tone.delay;

    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, startsAt);

    gain.gain.setValueAtTime(0.0001, startsAt);
    gain.gain.exponentialRampToValueAtTime(tone.volume, startsAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + tone.duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startsAt);
    oscillator.stop(startsAt + tone.duration);
  }
}

export function primeOrderReceivedSound(): void {
  const audio = getChimeAudio();
  if (audio) {
    audio.load();
  }
  const context = getAudioContext();
  if (context?.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
}

export function playOrderReceivedSound(enabled: boolean): void {
  if (!enabled) return;
  const audio = getChimeAudio();
  if (audio) {
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = 0.88;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        void playPromise.catch(() => {
          playFallbackChime();
        });
      }
      return;
    } catch {
      // Fall back to Web Audio chime
    }
  }
  playFallbackChime();
}
