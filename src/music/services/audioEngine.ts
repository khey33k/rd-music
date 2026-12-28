import type { AudioSettings, EqPresetId } from '../types/music';

const AUDIO_SETTINGS_KEY = 'am_audio_settings_v1';

/**
 * Detects iPhone / iPad / iPod (including iPadOS desktop UA).
 * On iOS WebKit, attaching AudioContext.createMediaElementSource() hijacks audio output
 * away from iOS's native AVPlayer pipeline, causing iOS to hard-cut sound whenever the
 * user switches apps or locks the screen. Keeping native <audio> on iOS guarantees
 * uninterrupted background & Lock Screen playback.
 */
export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
export const EQ_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'] as const;

export const EQ_PRESETS: Record<
  EqPresetId,
  { label: string; bands: [number, number, number, number, number] }
> = {
  off: { label: 'Désactivé', bands: [0, 0, 0, 0, 0] },
  bass: { label: 'Amplificateur de basses', bands: [6, 4, 0, 0, 1] },
  hiphop: { label: 'Hip-Hop / Rap', bands: [5, 3, -1, 2, 4] },
  electronic: { label: 'Électronique', bands: [5, 2, -1, 3, 5] },
  vocal: { label: 'Vocal', bands: [-2, 1, 4, 4, 1] },
  acoustic: { label: 'Acoustique', bands: [3, 1, 2, 3, 2] },
  latenight: { label: 'Nuit (Doux)', bands: [3, 2, 1, -1, -2] },
  custom: { label: 'Personnalisé', bands: [0, 0, 0, 0, 0] },
};

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      return {
        crossfadeSeconds: typeof parsed.crossfadeSeconds === 'number' ? parsed.crossfadeSeconds : 0,
        autoMix: Boolean(parsed.autoMix),
        autoMixSeconds: typeof parsed.autoMixSeconds === 'number' ? parsed.autoMixSeconds : 8,
        autoMixSkipIntro: parsed.autoMixSkipIntro !== undefined ? Boolean(parsed.autoMixSkipIntro) : true,
        eqPreset: parsed.eqPreset || 'off',
        eqBands:
          Array.isArray(parsed.eqBands) && parsed.eqBands.length === 5
            ? (parsed.eqBands as [number, number, number, number, number])
            : [0, 0, 0, 0, 0],
      };
    }
  } catch {
    // ignore
  }
  return {
    crossfadeSeconds: 0,
    autoMix: false,
    autoMixSeconds: 8,
    autoMixSkipIntro: true,
    eqPreset: 'off',
    eqBands: [0, 0, 0, 0, 0],
  };
}

export function saveAudioSettings(settings: AudioSettings): void {
  localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
}

/**
 * Dual-Deck Web Audio DJ Mixer + Shared 5-Band Equalizer.
 * Enables true smooth volume fading (GainNode) & outgoing DJ bass-sweep EVEN ON iOS SAFARI
 * (where HTMLAudioElement.volume is read-only!).
 */
export class DualDeckAudioMixer {
  private ctx: AudioContext | null = null;
  private sources: [MediaElementAudioSourceNode | null, MediaElementAudioSourceNode | null] = [null, null];
  private deckGains: [GainNode | null, GainNode | null] = [null, null];
  private deckHighPass: [BiquadFilterNode | null, BiquadFilterNode | null] = [null, null];
  private masterGain: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private attached = false;

  attachDecks(
    deckA: HTMLAudioElement,
    deckB: HTMLAudioElement,
    bands: [number, number, number, number, number],
    masterVol: number
  ): boolean {
    if (this.attached && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.applyBands(bands);
      this.setMasterVolume(masterVol);
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: (typeof AudioContext) | undefined }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = Math.max(0, Math.min(1, masterVol));

      const eqFilters = EQ_FREQUENCIES.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.0;
        f.gain.value = bands[idx] || 0;
        return f;
      });

      for (let i = 0; i < eqFilters.length - 1; i++) {
        const current = eqFilters[i];
        const next = eqFilters[i + 1];
        if (current && next) current.connect(next);
      }
      eqFilters[eqFilters.length - 1]?.connect(master);
      master.connect(ctx.destination);

      const decks: [HTMLAudioElement, HTMLAudioElement] = [deckA, deckB];
      for (let i = 0; i < 2; i++) {
        const deck = decks[i];
        if (!deck) continue;
        const src = ctx.createMediaElementSource(deck);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 20; // Transparent when not mixing
        hp.Q.value = 0.7;

        const gain = ctx.createGain();
        gain.gain.value = i === 0 ? 1 : 0;

        src.connect(hp);
        hp.connect(gain);
        if (eqFilters[0]) gain.connect(eqFilters[0]);

        this.sources[i] = src;
        this.deckHighPass[i] = hp;
        this.deckGains[i] = gain;
      }

      this.ctx = ctx;
      this.eqFilters = eqFilters;
      this.masterGain = master;
      this.attached = true;
      return true;
    } catch {
      return false;
    }
  }

  isAttached(): boolean {
    return this.attached && this.ctx !== null;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMasterVolume(vol: number) {
    if (!this.ctx || !this.masterGain) return;
    const clamped = Math.max(0, Math.min(1, vol));
    this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
  }

  setDeckGain(deckIdx: 0 | 1, gainVal: number, rampSec = 0.06) {
    const node = this.deckGains[deckIdx];
    if (!this.ctx || !node) return;
    const clamped = Math.max(0, Math.min(1, gainVal));
    const now = this.ctx.currentTime;
    node.gain.cancelScheduledValues(now);
    node.gain.setTargetAtTime(clamped, now, Math.max(0.015, rampSec / 3));
  }

  /** Smoothly sweep high-pass filter during DJ AutoMix so outgoing & incoming basslines never clash */
  setDeckBassSweep(deckIdx: 0 | 1, freqHz: number, rampSec = 0.25) {
    const hp = this.deckHighPass[deckIdx];
    if (!this.ctx || !hp) return;
    const clamped = Math.max(20, Math.min(500, freqHz));
    hp.frequency.setTargetAtTime(clamped, this.ctx.currentTime, Math.max(0.04, rampSec / 3));
  }

  applyBands(bands: [number, number, number, number, number]) {
    if (!this.ctx || this.eqFilters.length !== 5) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      this.eqFilters[i]?.gain.setTargetAtTime(bands[i] || 0, now, 0.04);
    }
  }

  dispose() {
    try {
      this.sources[0]?.disconnect();
      this.sources[1]?.disconnect();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.sources = [null, null];
    this.deckGains = [null, null];
    this.deckHighPass = [null, null];
    this.masterGain = null;
    this.eqFilters = [];
    this.attached = false;
  }
}
