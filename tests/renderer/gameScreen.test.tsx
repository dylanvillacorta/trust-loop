// @vitest-environment jsdom
import { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatch } from '../../src/logic/index';
import { App } from '../../src/renderer/App';
import { soundEngine } from '../../src/renderer/audio';
import { GameScreen } from '../../src/renderer/screens/GameScreen';
import { PARTNER_BY_ID, type PartnerInfo } from '../../src/shared/partners';
import type {
  MatchRecord,
  TrustLoopApi,
  UserProfile,
  UserSettings,
  UsersData,
} from '../../src/shared/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function clickButtonByText(
  container: HTMLElement,
  text: string,
): HTMLButtonElement {
  const buttons = Array.from(container.querySelectorAll('button'));
  const found = buttons.find((b) => b.textContent?.includes(text));
  if (!found) {
    throw new Error(`No se encontró el botón con texto: ${text}`);
  }
  act(() => {
    found.click();
  });
  return found;
}

function pressKey(
  key: string,
  options: { repeat?: boolean; target?: EventTarget } = {},
): void {
  act(() => {
    const event = new KeyboardEvent('keydown', {
      key,
      repeat: options.repeat ?? false,
      bubbles: true,
      cancelable: true,
    });
    if (options.target) {
      options.target.dispatchEvent(event);
    } else {
      window.dispatchEvent(event);
    }
  });
}

function createMockApi(initial?: {
  users?: UserProfile[];
  activeUserId?: string | null;
  settings?: Partial<UserSettings>;
  matches?: MatchRecord[];
}): TrustLoopApi {
  let users: UserProfile[] = initial?.users ? [...initial.users] : [];
  let activeUserId: string | null = initial?.activeUserId ?? null;
  let settings: UserSettings = {
    version: 1,
    highContrast: false,
    textSize: 'normal',
    reduceMotion: false,
    audioEnabled: true,
    audioVolume: 0.7,
    hasSeenGuide: true,
    ...initial?.settings,
  };
  let matches: MatchRecord[] = initial?.matches ? [...initial.matches] : [];

  return {
    getUsers: vi.fn(async (): Promise<UsersData> => ({
      version: 1,
      activeUserId,
      users: [...users],
    })),
    getActiveUser: vi.fn(
      async () => users.find((u) => u.id === activeUserId) ?? null,
    ),
    selectUser: vi.fn(async (userId: string) => {
      const found = users.find((u) => u.id === userId);
      if (!found) {
        throw new Error('Perfil no encontrado');
      }
      activeUserId = found.id;
      return found;
    }),
    createUser: vi.fn(async (name: string) => {
      const created: UserProfile = {
        id: `user-${users.length + 1}`,
        name,
        createdAt: '2026-11-17T09:00:00.000Z',
        lastActiveAt: '2026-11-17T09:00:00.000Z',
      };
      users = [created, ...users];
      activeUserId = created.id;
      return created;
    }),
    deleteUser: vi.fn(async (userId: string): Promise<UsersData> => {
      users = users.filter((u) => u.id !== userId);
      if (activeUserId === userId) {
        activeUserId = null;
      }
      return { version: 1, activeUserId, users: [...users] };
    }),
    getSettings: vi.fn(async () => ({ ...settings })),
    updateSettings: vi.fn(async (patch: Partial<UserSettings>) => {
      settings = { ...settings, ...patch };
      return { ...settings };
    }),
    getMatches: vi.fn(async () => [...matches]),
    saveCheckpoint: vi.fn(async (match: MatchRecord) => {
      const idx = matches.findIndex((m) => m.id === match.id);
      if (idx >= 0) {
        matches = matches.map((m, i) => (i === idx ? match : m));
      } else {
        matches = [match, ...matches];
      }
      return [...matches];
    }),
    discardMatch: vi.fn(async () => {
      matches = matches.filter((m) => m.status !== 'in_progress');
      return [...matches];
    }),
    getStoragePath: vi.fn(async () => 'C:\\temp\\TrustLoop'),
  };
}

describe('GameScreen y flujo completo de partida (jsdom)', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-17T10:00:00.000Z'));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    delete (window as unknown as { trustLoopApi?: TrustLoopApi }).trustLoopApi;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('recorre las 4 fases, guarda checkpoints por ronda y por guess, y completa los 6 encuentros (33 rondas)', async () => {
    const initialMatch = createMatch(
      4242,
      { mood: 4, stress: 2 },
      '2026-11-17T10:00:00.000Z',
      'match-full-1',
    );
    const saveCheckpoint = vi.fn(async (_updated: MatchRecord) => {});
    const onExitToMenu = vi.fn();
    const onFinishEncounters = vi.fn();

    await act(async () => {
      root.render(
        <GameScreen
          match={initialMatch}
          onExitToMenu={onExitToMenu}
          onSaveCheckpoint={saveCheckpoint}
          onFinishEncounters={onFinishEncounters}
        />,
      );
    });

    for (let encIdx = 0; encIdx < 6; encIdx += 1) {
      const enc = initialMatch.encounters[encIdx];
      const partnerName =
        PARTNER_BY_ID[enc.partnerId as PartnerInfo['id']].name;

      // Fase intro
      expect(container.textContent).toContain(`COMPAÑERO ${enc.index} DE 6`);
      expect(container.textContent).toContain(`${enc.roundsTotal} rondas`);
      if (enc.block === 2) {
        expect(container.textContent).toContain('estilos más difíciles');
      }
      expect(container.textContent).not.toContain('Anterior');

      vi.advanceTimersByTime(250);
      if (encIdx % 2 === 0) {
        clickButtonByText(container, 'Empezar a jugar');
      } else {
        pressKey('Enter');
      }

      for (let r = 1; r <= enc.roundsTotal; r += 1) {
        // Fase decide
        expect(container.textContent).toContain(
          `Ronda ${r} de ${enc.roundsTotal}`,
        );
        expect(container.textContent).toContain('¿Qué decides en esta ronda?');
        expect(container.textContent).toContain('Ahora');
        expect(container.textContent).toContain(
          `${partnerName} elige al mismo tiempo que tú.`,
        );

        vi.advanceTimersByTime(250);
        if (r % 2 === 1) {
          clickButtonByText(container, 'Cooperar');
        } else {
          pressKey('p');
        }

        // Fase result
        const liveRegion = container.querySelector('[aria-live="polite"]');
        expect(liveRegion?.textContent).toBeTruthy();
        expect(container.textContent).toContain(
          r < enc.roundsTotal ? 'Siguiente ronda' : 'Elegir estilo',
        );

        vi.advanceTimersByTime(250);
        if (r % 2 === 1) {
          clickButtonByText(
            container,
            r < enc.roundsTotal ? 'Siguiente ronda' : 'Elegir estilo',
          );
        } else {
          pressKey(' ');
        }
      }

      // Fase guess
      expect(container.textContent).toContain('encuentro terminado');
      expect(container.textContent).toContain(
        `¿Cómo crees que juega ${partnerName}?`,
      );
      const confirmBtn = Array.from(container.querySelectorAll('button')).find(
        (b) =>
          b.textContent?.includes(
            enc.index < 6 ? 'Siguiente compañero' : 'Terminar partida',
          ),
      );
      expect(confirmBtn?.disabled).toBe(true);

      if (encIdx % 2 === 0) {
        clickButtonByText(container, 'Siempre coopera');
      } else {
        pressKey('ArrowRight');
      }

      expect(confirmBtn?.disabled).toBe(false);
      vi.advanceTimersByTime(250);
      if (encIdx % 2 === 0) {
        clickButtonByText(
          container,
          enc.index < 6 ? 'Siguiente compañero' : 'Terminar partida',
        );
      } else {
        pressKey('Enter');
      }
    }

    // 33 rondas + 6 guesses = 39 checkpoints
    expect(saveCheckpoint).toHaveBeenCalledTimes(39);
    expect(onFinishEncounters).toHaveBeenCalledTimes(1);
  });

  it('bloquea event.repeat y aplica antirrebote para evitar dobles decisiones', async () => {
    const initialMatch = createMatch(
      777,
      { mood: 3, stress: 3 },
      '2026-11-17T10:00:00.000Z',
      'match-debounce',
    );
    const saveCheckpoint = vi.fn(async () => {});

    await act(async () => {
      root.render(
        <GameScreen
          match={initialMatch}
          onExitToMenu={vi.fn()}
          onSaveCheckpoint={saveCheckpoint}
        />,
      );
    });

    // Avanzar de intro a decide
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    expect(container.textContent).toContain('¿Qué decides en esta ronda?');

    // event.repeat debe ser ignorado
    vi.advanceTimersByTime(250);
    pressKey('c', { repeat: true });
    expect(saveCheckpoint).toHaveBeenCalledTimes(0);
    expect(container.textContent).toContain('¿Qué decides en esta ronda?');

    // Tecla C válida
    pressKey('c');
    expect(saveCheckpoint).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Siguiente ronda');

    // Antirrebote: Enter inmediato (< 180 ms) no debe avanzar a ronda 2
    pressKey('Enter');
    expect(container.textContent).toContain('Siguiente ronda');

    // Pasado el antirrebote, Enter avanza a ronda 2
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    expect(container.textContent).toContain('Ronda 2 de 6');
  });

  it('suprime animaciones cuando reduceMotion es true', async () => {
    const initialMatch = createMatch(
      999,
      { mood: 3, stress: 3 },
      '2026-11-17T10:00:00.000Z',
      'match-motion',
    );

    await act(async () => {
      root.render(
        <GameScreen
          match={initialMatch}
          reduceMotion={true}
          onExitToMenu={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('.game-stage-animate')).toBeNull();
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    vi.advanceTimersByTime(250);
    pressKey('c');
    expect(container.querySelector('.game-result-animate')).toBeNull();
  });

  it('pausa y retoma en el punto exacto con las mismas decisiones de random y respeta audio silenciado', async () => {
    const playSpy = vi.spyOn(soundEngine, 'play');
    const user: UserProfile = {
      id: 'u1',
      name: 'Sofía',
      createdAt: '2026-11-17T09:00:00.000Z',
      lastActiveAt: '2026-11-17T09:00:00.000Z',
    };
    const match = createMatch(
      5555,
      { mood: 4, stress: 2 },
      '2026-11-17T09:30:00.000Z',
      'match-resume',
    );
    // Encuentro 1 completo con 1 ronda jugada -> debe retomar en decide ronda 2
    const api = createMockApi({
      users: [user],
      activeUserId: user.id,
      settings: { audioEnabled: false, audioVolume: 0.7 },
      matches: [match],
    });
    (window as unknown as { trustLoopApi: TrustLoopApi }).trustLoopApi = api;

    await act(async () => {
      root.render(
        <App stateOptions={{ initialScreen: 'MENU', splashDurationMs: 10 }} />,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Continuar');
    clickButtonByText(container, 'Continuar');

    // En GAME intro del encuentro 1
    expect(container.textContent).toContain('COMPAÑERO 1 DE 6');
    vi.advanceTimersByTime(250);
    pressKey('Enter');

    // Ronda 1
    vi.advanceTimersByTime(250);
    pressKey('c');
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.textContent).toContain('Siguiente ronda');

    // Pausar y salir al menú
    clickButtonByText(container, 'Pausar y salir al menú');
    expect(container.textContent).toContain('Continuar');
    expect(container.textContent).toContain('Compañero 1 de 6');
    expect(container.textContent).toContain('Ronda 2');

    // Retomar -> debe ir directo a decide Ronda 2 (nunca a result)
    clickButtonByText(container, 'Continuar');
    expect(container.textContent).toContain('Ronda 2 de 6');
    expect(container.textContent).toContain('¿Qué decides en esta ronda?');

    // Con audioEnabled: false, soundEngine.play devolvió false y no sonó nada
    expect(soundEngine.getConfig().enabled).toBe(false);
    for (const res of playSpy.mock.results) {
      expect(res.value).toBe(false);
    }
  });
});
