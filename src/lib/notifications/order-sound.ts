let audioContext: AudioContext | null = null;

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

export function primeOrderReceivedSound(): void {
  const context = getAudioContext();
  if (context?.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
}

export function playOrderReceivedSound(enabled: boolean): void {
  if (!enabled) return;
  const context = getAudioContext();
  if (!context || context.state === "closed") return;
  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }

  const tones: {
    frequency: number;
    endFrequency?: number;
    delay: number;
    duration: number;
    volume: number;
    type: OscillatorType;
  }[] = [
    {
      frequency: 246.94,
      endFrequency: 174.61,
      delay: 0,
      duration: 0.11,
      volume: 0.018,
      type: "triangle",
    },
    { frequency: 587.33, delay: 0.035, duration: 0.48, volume: 0.024, type: "sine" },
    { frequency: 880, delay: 0.075, duration: 0.4, volume: 0.016, type: "sine" },
    { frequency: 1174.66, delay: 0.11, duration: 0.32, volume: 0.009, type: "sine" },
  ];

  for (const tone of tones) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const startsAt = context.currentTime + 0.015 + tone.delay;

    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, startsAt);
    if (tone.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(
        tone.endFrequency,
        startsAt + tone.duration * 0.7
      );
    }

    gain.gain.setValueAtTime(0.0001, startsAt);
    gain.gain.exponentialRampToValueAtTime(tone.volume, startsAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startsAt + tone.duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startsAt);
    oscillator.stop(startsAt + tone.duration);
  }
}
