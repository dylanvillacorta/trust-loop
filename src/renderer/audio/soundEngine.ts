export type SoundEffect = 'click' | 'decision' | 'result' | 'encounterEnd';

export interface SoundConfig {
  enabled: boolean;
  volume: number;
}

export interface AudioParamLike {
  setValueAtTime: (value: number, startTime: number) => void;
  linearRampToValueAtTime?: (value: number, endTime: number) => void;
  exponentialRampToValueAtTime?: (value: number, endTime: number) => void;
}

export interface OscillatorNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  connect: (destination: AudioNodeLike) => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

export interface GainNodeLike {
  gain: AudioParamLike;
  connect: (destination: AudioNodeLike) => void;
}

export interface AudioNodeLike {
  connect?: (destination: AudioNodeLike) => void;
}

export interface AudioContextLike {
  currentTime: number;
  state?: string;
  destination: AudioNodeLike;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  createOscillator: () => OscillatorNodeLike;
  createGain: () => GainNodeLike;
}

export interface SoundEngineOptions {
  enabled?: boolean;
  volume?: number;
  createAudioContext?: () => AudioContextLike | null;
}

export interface SoundEngine {
  setConfig: (patch: Partial<SoundConfig>) => void;
  getConfig: () => SoundConfig;
  play: (effect: SoundEffect) => boolean;
  dispose: () => void;
}

interface ToneStep {
  freqStart: number;
  freqEnd?: number;
  delaySec: number;
  durationSec: number;
  type: OscillatorType;
  peakGain: number;
}

const EFFECT_PATTERNS: Record<SoundEffect, ToneStep[]> = {
  click: [
    {
      freqStart: 760,
      freqEnd: 460,
      delaySec: 0,
      durationSec: 0.045,
      type: 'sine',
      peakGain: 0.14,
    },
  ],
  decision: [
    {
      freqStart: 440,
      freqEnd: 554.37,
      delaySec: 0,
      durationSec: 0.065,
      type: 'sine',
      peakGain: 0.16,
    },
  ],
  result: [
    {
      freqStart: 523.25,
      delaySec: 0.06,
      durationSec: 0.085,
      type: 'triangle',
      peakGain: 0.18,
    },
    {
      freqStart: 659.25,
      delaySec: 0.14,
      durationSec: 0.14,
      type: 'sine',
      peakGain: 0.2,
    },
  ],
  encounterEnd: [
    {
      freqStart: 523.25,
      delaySec: 0,
      durationSec: 0.09,
      type: 'sine',
      peakGain: 0.18,
    },
    {
      freqStart: 659.25,
      delaySec: 0.08,
      durationSec: 0.09,
      type: 'sine',
      peakGain: 0.2,
    },
    {
      freqStart: 783.99,
      delaySec: 0.16,
      durationSec: 0.18,
      type: 'sine',
      peakGain: 0.22,
    },
  ],
};

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

function defaultCreateAudioContext(): AudioContextLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (typeof ctor !== 'function') {
    return null;
  }
  try {
    return new ctor() as unknown as AudioContextLike;
  } catch {
    return null;
  }
}

/**
 * Crea un motor de efectos sonoros sintetizados con Web Audio API.
 * Respeta el estado habilitado y el volumen (0..1) al instante.
 */
export function createSoundEngine(options: SoundEngineOptions = {}): SoundEngine {
  let config: SoundConfig = {
    enabled: options.enabled ?? true,
    volume: clampVolume(options.volume ?? 0.7),
  };
  let ctx: AudioContextLike | null = null;
  const factory = options.createAudioContext ?? defaultCreateAudioContext;

  function ensureContext(): AudioContextLike | null {
    if (ctx && ctx.state !== 'closed') {
      return ctx;
    }
    ctx = null;
    try {
      ctx = factory();
      return ctx;
    } catch {
      return null;
    }
  }

  return {
    setConfig(patch: Partial<SoundConfig>): void {
      config = {
        enabled:
          patch.enabled !== undefined ? Boolean(patch.enabled) : config.enabled,
        volume:
          patch.volume !== undefined
            ? clampVolume(patch.volume)
            : config.volume,
      };
    },

    getConfig(): SoundConfig {
      return { ...config };
    },

    play(effect: SoundEffect): boolean {
      if (!config.enabled || config.volume <= 0) {
        return false;
      }

      const audioCtx = ensureContext();
      if (!audioCtx) {
        return false;
      }

      try {
        if (
          audioCtx.state === 'suspended' &&
          typeof audioCtx.resume === 'function'
        ) {
          void audioCtx.resume().catch(() => {});
        }

        const now = audioCtx.currentTime;
        const steps = EFFECT_PATTERNS[effect];

        for (const step of steps) {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          const startAt = now + step.delaySec;
          const endAt = startAt + step.durationSec;
          const targetGain = Math.max(0.0001, step.peakGain * config.volume);

          osc.type = step.type;
          osc.frequency.setValueAtTime(step.freqStart, startAt);
          if (
            step.freqEnd !== undefined &&
            osc.frequency.exponentialRampToValueAtTime
          ) {
            osc.frequency.exponentialRampToValueAtTime(
              Math.max(20, step.freqEnd),
              endAt,
            );
          }

          gain.gain.setValueAtTime(0.0001, startAt);
          if (gain.gain.linearRampToValueAtTime) {
            gain.gain.linearRampToValueAtTime(
              targetGain,
              startAt + Math.min(0.015, step.durationSec * 0.25),
            );
          } else {
            gain.gain.setValueAtTime(targetGain, startAt);
          }
          if (gain.gain.exponentialRampToValueAtTime) {
            gain.gain.exponentialRampToValueAtTime(0.0001, endAt);
          } else {
            gain.gain.setValueAtTime(0.0001, endAt);
          }

          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(startAt);
          osc.stop(endAt + 0.01);
        }

        return true;
      } catch {
        return false;
      }
    },

    dispose(): void {
      if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
        try {
          void ctx.close().catch(() => {});
        } catch {
          // Ignorar errores al cerrar AudioContext en entornos restringidos
        }
      }
      ctx = null;
    },
  };
}

export const soundEngine = createSoundEngine();
