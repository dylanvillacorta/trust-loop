import { describe, expect, it, vi } from 'vitest';
import {
  createSoundEngine,
  type AudioContextLike,
  type GainNodeLike,
  type OscillatorNodeLike,
} from '../../src/renderer/audio';

function createMockAudioContext(): {
  ctx: AudioContextLike;
  oscillators: OscillatorNodeLike[];
  gains: GainNodeLike[];
  closeSpy: ReturnType<typeof vi.fn>;
} {
  const oscillators: OscillatorNodeLike[] = [];
  const gains: GainNodeLike[] = [];
  const closeSpy = vi.fn(async () => {});

  const ctx: AudioContextLike = {
    currentTime: 10,
    state: 'running',
    destination: {},
    close: closeSpy,
    createOscillator: vi.fn(() => {
      const osc: OscillatorNodeLike = {
        type: 'sine',
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }),
    createGain: vi.fn(() => {
      const gain: GainNodeLike = {
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
      gains.push(gain);
      return gain;
    }),
  };

  return { ctx, oscillators, gains, closeSpy };
}

describe('Motor de audio (Web Audio)', () => {
  it('reproduce los efectos click, decision, result y encounterEnd cuando está habilitado', () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const engine = createSoundEngine({
      enabled: true,
      volume: 0.8,
      createAudioContext: factory,
    });

    expect(engine.play('click')).toBe(true);
    expect(engine.play('decision')).toBe(true);
    expect(engine.play('result')).toBe(true);
    expect(engine.play('encounterEnd')).toBe(true);

    expect(factory).toHaveBeenCalledTimes(1);
    expect(mock.oscillators.length).toBeGreaterThanOrEqual(4);
    expect(mock.gains.length).toBe(mock.oscillators.length);

    engine.dispose();
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
  });

  it('no crea AudioContext ni reproduce nada cuando audioEnabled es false', () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const engine = createSoundEngine({
      enabled: false,
      volume: 0.7,
      createAudioContext: factory,
    });

    expect(engine.play('click')).toBe(false);
    expect(engine.play('decision')).toBe(false);
    expect(engine.play('result')).toBe(false);
    expect(engine.play('encounterEnd')).toBe(false);

    expect(factory).not.toHaveBeenCalled();
    expect(mock.oscillators).toHaveLength(0);
  });

  it('aplica cambios de enabled y volume (0..1) al instante', () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const engine = createSoundEngine({
      enabled: true,
      volume: 0.5,
      createAudioContext: factory,
    });

    expect(engine.play('click')).toBe(true);
    const initialCount = mock.oscillators.length;

    engine.setConfig({ volume: 0 });
    expect(engine.getConfig().volume).toBe(0);
    expect(engine.play('decision')).toBe(false);
    expect(mock.oscillators).toHaveLength(initialCount);

    engine.setConfig({ volume: 1.5, enabled: true });
    expect(engine.getConfig().volume).toBe(1);
    expect(engine.play('result')).toBe(true);
    expect(mock.oscillators.length).toBeGreaterThan(initialCount);

    const countAfterResult = mock.oscillators.length;
    engine.setConfig({ enabled: false });
    expect(engine.play('encounterEnd')).toBe(false);
    expect(mock.oscillators).toHaveLength(countAfterResult);
  });
});
