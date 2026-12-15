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

  it('verifica cada regla de estilo, las 4 combinaciones de la matriz, no revelación durante la partida, traición en última ronda y transición Bloque 1 -> Bloque 2 -> POST', async () => {
    const baseMatch = createMatch(
      1234,
      { mood: 4, stress: 2 },
      '2026-11-17T10:00:00.000Z',
      'match-rules-matrix',
    );
    // Orden determinista conocido de los 6 estilos para probar cada regla y las 4 celdas de la matriz
    const orderedStyles = [
      'always_cooperate',
      'reciprocal',
      'opportunist',
      'grudger',
      'random',
      'switcher',
    ] as const;
    const randomPlan = [
      'cooperate',
      'protect',
      'cooperate',
      'protect',
      'protect',
    ] as const;
    const controlledMatch: MatchRecord = {
      ...baseMatch,
      encounters: baseMatch.encounters.map((enc, idx) => ({
        ...enc,
        style: orderedStyles[idx],
        randomPlan: orderedStyles[idx] === 'random' ? [...randomPlan] : null,
      })),
    };

    const checkpoints: MatchRecord[] = [];
    const saveCheckpoint = vi.fn(async (updated: MatchRecord) => {
      checkpoints.push(updated);
    });
    const onFinishEncounters = vi.fn();

    await act(async () => {
      root.render(
        <GameScreen
          match={controlledMatch}
          onExitToMenu={vi.fn()}
          onSaveCheckpoint={saveCheckpoint}
          onFinishEncounters={onFinishEncounters}
        />,
      );
    });

    // Elecciones del estudiante por encuentro para ejercitar todas las reglas y las 4 combinaciones (3/3, 0/5, 5/0, 1/1)
    const studentPlans: Array<Array<'cooperate' | 'protect'>> = [
      // 1. always_cooperate (6r): C, P, C, C, C, C -> cubre 3/3 y 5/0
      ['cooperate', 'protect', 'cooperate', 'cooperate', 'cooperate', 'cooperate'],
      // 2. reciprocal (6r): P (vs C -> 5/0), C (vs P -> 0/5 traición!), P (vs C -> 5/0), P (vs P -> 1/1), C (vs P -> 0/5), C (vs C -> 3/3)
      ['protect', 'cooperate', 'protect', 'protect', 'cooperate', 'cooperate'],
      // 3. opportunist (6r): C, C (vs P -> 0/5), C, C (vs P -> 0/5), C, P -> última ronda sin traición
      ['cooperate', 'cooperate', 'cooperate', 'cooperate', 'cooperate', 'protect'],
      // 4. grudger (5r): C (vs C), P (vs C -> 5/0), C (vs P -> 0/5 traición), P (vs P -> 1/1), C (vs P -> 0/5 traición en última ronda)
      ['cooperate', 'protect', 'cooperate', 'protect', 'cooperate'],
      // 5. random (5r, plan [C, P, C, P, P]): C, C, P, C, C
      ['cooperate', 'cooperate', 'protect', 'cooperate', 'cooperate'],
      // 6. switcher (5r, [C, C, P, P, P]): C, C, C (traición), P, C (traición en última ronda)
      ['cooperate', 'cooperate', 'cooperate', 'protect', 'cooperate'],
    ];

    const expectedPartnerPlans: Array<Array<'cooperate' | 'protect'>> = [
      ['cooperate', 'cooperate', 'cooperate', 'cooperate', 'cooperate', 'cooperate'],
      ['cooperate', 'protect', 'cooperate', 'protect', 'protect', 'cooperate'],
      ['cooperate', 'protect', 'cooperate', 'protect', 'cooperate', 'cooperate'],
      ['cooperate', 'cooperate', 'protect', 'protect', 'protect'],
      ['cooperate', 'protect', 'cooperate', 'protect', 'protect'],
      ['cooperate', 'cooperate', 'protect', 'protect', 'protect'],
    ];

    const seenOutcomes = new Set<string>();

    for (let encIdx = 0; encIdx < 6; encIdx += 1) {
      const enc = controlledMatch.encounters[encIdx];
      const partnerName =
        PARTNER_BY_ID[enc.partnerId as PartnerInfo['id']].name;

      // Verificar transición Bloque 1 -> Bloque 2 en el encuentro 4
      if (encIdx === 3) {
        expect(container.textContent).toContain(
          'BLOQUE 2 · AVANZADO · COMPAÑERO 4 DE 6',
        );
        expect(container.textContent).toContain(
          `Bloque 2 · Ahora juegas con ${partnerName}`,
        );
        expect(container.textContent).toContain('5 rondas');
        expect(container.querySelectorAll('.game-header-dot')).toHaveLength(5);
        // Tabla lateral de historial tiene 5 filas en Bloque 2
        const sideTables = container.querySelectorAll('.game-side-table');
        expect(sideTables[0]?.querySelectorAll('tbody tr')).toHaveLength(5);
      }

      // Nunca se muestran acumulados ni valoraciones en intro
      expect(container.textContent).not.toContain('Puntaje individual');
      expect(container.textContent).not.toContain('Puntaje grupal');
      expect(container.textContent).not.toContain('egoísta');
      expect(container.textContent).not.toContain('ingenuo');

      vi.advanceTimersByTime(250);
      clickButtonByText(container, 'Empezar a jugar');

      for (let r = 0; r < enc.roundsTotal; r += 1) {
        const sChoice = studentPlans[encIdx][r];
        const pChoice = expectedPartnerPlans[encIdx][r];

        vi.advanceTimersByTime(250);
        clickButtonByText(
          container,
          sChoice === 'cooperate' ? 'Cooperar' : 'Protegerme',
        );

        // Verificar puntos exactos en tarjetas de resultado y texto aria-live
        const studentPtsEl = container.querySelector(
          '.game-result-points--student',
        );
        const partnerPtsEl = container.querySelector(
          '.game-result-points--partner',
        );
        const liveRegion = container.querySelector('[aria-live="polite"]');

        if (sChoice === 'cooperate' && pChoice === 'cooperate') {
          expect(studentPtsEl?.textContent).toBe('+3');
          expect(partnerPtsEl?.textContent).toBe('+3');
          expect(liveRegion?.textContent).toContain('Ambos cooperaron');
          seenOutcomes.add('3/3');
        } else if (sChoice === 'cooperate' && pChoice === 'protect') {
          expect(studentPtsEl?.textContent).toBe('+0');
          expect(partnerPtsEl?.textContent).toBe('+5');
          expect(liveRegion?.textContent).toContain(
            `Cooperaste y ${partnerName} se protegió`,
          );
          seenOutcomes.add('0/5');
        } else if (sChoice === 'protect' && pChoice === 'cooperate') {
          expect(studentPtsEl?.textContent).toBe('+5');
          expect(partnerPtsEl?.textContent).toBe('+0');
          expect(liveRegion?.textContent).toContain(
            `Te protegiste y ${partnerName} cooperó`,
          );
          seenOutcomes.add('5/0');
        } else {
          expect(studentPtsEl?.textContent).toBe('+1');
          expect(partnerPtsEl?.textContent).toBe('+1');
          expect(liveRegion?.textContent).toContain('Ambos se protegieron');
          seenOutcomes.add('1/1');
        }

        // Durante result no hay acumulados ni estilo revelado
        expect(container.textContent).not.toContain('Puntaje individual');
        expect(container.textContent).not.toContain('Siempre coopera');

        vi.advanceTimersByTime(250);
        clickButtonByText(
          container,
          r + 1 < enc.roundsTotal ? 'Siguiente ronda' : 'Elegir estilo',
        );
      }

      // En guess no hay ningún radio preseleccionado que delate el estilo real
      const radios = Array.from(
        container.querySelectorAll('[role="radio"]'),
      );
      expect(radios.every((r) => r.getAttribute('aria-checked') === 'false')).toBe(
        true,
      );

      clickButtonByText(container, 'No estoy seguro');
      vi.advanceTimersByTime(250);
      clickButtonByText(
        container,
        encIdx < 5 ? 'Siguiente compañero' : 'Terminar partida',
      );
    }

    expect(seenOutcomes).toEqual(new Set(['3/3', '0/5', '5/0', '1/1']));
    expect(onFinishEncounters).toHaveBeenCalledTimes(1);

    const finalMatch = checkpoints[checkpoints.length - 1];
    expect(finalMatch.encounters[3].rounds[4].betrayal).toBe(true);
    expect(finalMatch.encounters[5].rounds[4].betrayal).toBe(true);
    // 3 traiciones en última ronda (encuentros 4, 5 y 6) + 8 en rondas previas = 11 recibidas y 8 con respuesta observable
    expect(finalMatch.metrics.betrayalsReceived).toBe(11);
    expect(
      finalMatch.metrics.betrayalResponses.cooperated +
        finalMatch.metrics.betrayalResponses.protected,
    ).toBe(8);
  });

  it('pausa en intro, decide, result (incluida última ronda) y guess; retoma random igual y reanuda en guess del sexto encuentro hacia POST y FEEDBACK', async () => {
    const user: UserProfile = {
      id: 'u1',
      name: 'Sofía',
      createdAt: '2026-11-17T09:00:00.000Z',
      lastActiveAt: '2026-11-17T09:00:00.000Z',
    };
    const match = createMatch(
      2026,
      { mood: 4, stress: 2 },
      '2026-11-17T09:30:00.000Z',
      'match-all-phases',
    );
    const api = createMockApi({
      users: [user],
      activeUserId: user.id,
      settings: { audioEnabled: true, audioVolume: 0.7 },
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

    // 1) Pausar en intro -> MENU muestra Compañero 1 de 6 · Ronda 1 -> retoma en intro
    clickButtonByText(container, 'Continuar');
    expect(container.textContent).toContain('Ahora juegas con');
    clickButtonByText(container, 'Pausar y salir al menú');
    expect(container.textContent).toContain('Compañero 1 de 6');
    expect(container.textContent).toContain('Ronda 1');

    // 2) Ir a decide Ronda 1, pausar en decide -> MENU muestra Compañero 1 de 6 · Ronda 1 -> retoma en intro (0 rondas jugadas)
    clickButtonByText(container, 'Continuar');
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    expect(container.textContent).toContain('¿Qué decides en esta ronda?');
    clickButtonByText(container, 'Pausar y salir al menú');
    expect(container.textContent).toContain('Compañero 1 de 6');
    expect(container.textContent).toContain('Ronda 1');

    // 3) Jugar rondas 1..5 y pausar en result de la ronda 6 (última ronda) -> retoma en guess (nunca en result)
    clickButtonByText(container, 'Continuar');
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    for (let r = 1; r <= 6; r += 1) {
      vi.advanceTimersByTime(250);
      pressKey('c');
      await act(async () => {
        await Promise.resolve();
      });
      if (r < 6) {
        vi.advanceTimersByTime(250);
        pressKey('Enter');
      }
    }
    // Estamos en result de ronda 6 (última)
    expect(container.textContent).toContain('Elegir estilo');
    clickButtonByText(container, 'Pausar y salir al menú');
    expect(container.textContent).toContain('Compañero 1 de 6');
    expect(container.textContent).toContain('Ronda 6');

    clickButtonByText(container, 'Continuar');
    expect(container.textContent).toContain('encuentro terminado');
    expect(container.textContent).toContain('Siguiente compañero');

    // Pausar en guess también vuelve a MENU con Compañero 1 de 6 · Ronda 6 y retoma en guess
    clickButtonByText(container, 'Pausar y salir al menú');
    expect(container.textContent).toContain('Compañero 1 de 6');
    expect(container.textContent).toContain('Ronda 6');
    clickButtonByText(container, 'Continuar');
    expect(container.textContent).toContain('encuentro terminado');

    // 4) Reabrir app con un encuentro random a medias (rondas 1 y 2 jugadas) y verificar decisiones idénticas
    const baseRandomMatch = createMatch(
      8888,
      { mood: 3, stress: 3 },
      '2026-11-17T11:00:00.000Z',
      'match-random-resume',
    );
    const randomIdx = baseRandomMatch.encounters.findIndex(
      (e) => e.style === 'random',
    );
    expect(randomIdx).toBeGreaterThanOrEqual(3);
    const expectedRandomPlan = [
      ...(baseRandomMatch.encounters[randomIdx].randomPlan ?? []),
    ];
    let seededMatch: MatchRecord = {
      ...baseRandomMatch,
      encounters: baseRandomMatch.encounters.map((enc, idx) => {
        if (idx < randomIdx) {
          const fakeRounds = Array.from({ length: enc.roundsTotal }, (_, r) => ({
            round: r + 1,
            studentChoice: 'cooperate' as const,
            partnerChoice: 'cooperate' as const,
            studentPoints: 3 as const,
            partnerPoints: 3 as const,
            betrayal: false,
          }));
          return { ...enc, rounds: fakeRounds, guess: enc.style };
        }
        if (idx === randomIdx) {
          return {
            ...enc,
            rounds: expectedRandomPlan.slice(0, 2).map((pChoice, r) => ({
              round: r + 1,
              studentChoice: 'cooperate' as const,
              partnerChoice: pChoice,
              studentPoints: pChoice === 'cooperate' ? 3 : 0,
              partnerPoints: pChoice === 'cooperate' ? 3 : 5,
              betrayal: pChoice === 'protect',
            })),
          };
        }
        return enc;
      }),
    };

    const randomApi = createMockApi({
      users: [user],
      activeUserId: user.id,
      matches: [seededMatch],
    });
    (window as unknown as { trustLoopApi: TrustLoopApi }).trustLoopApi =
      randomApi;

    // Simular cierre y reapertura de la app con un encuentro random a medias
    act(() => {
      root.unmount();
    });
    root = ReactDOM.createRoot(container);

    await act(async () => {
      root.render(
        <App stateOptions={{ initialScreen: 'MENU', splashDurationMs: 10 }} />,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain(`Compañero ${randomIdx + 1} de 6`);
    expect(container.textContent).toContain('Ronda 3');
    clickButtonByText(container, 'Continuar');

    for (let r = 3; r <= 5; r += 1) {
      expect(container.textContent).toContain(`Ronda ${r} de 5`);
      vi.advanceTimersByTime(250);
      pressKey('c');
      await act(async () => {
        await Promise.resolve();
      });
      const partnerChoiceText =
        expectedRandomPlan[r - 1] === 'cooperate' ? 'Cooperó' : 'Se protegió';
      const partnerCard = container.querySelector('.game-result-card--partner');
      expect(partnerCard?.textContent).toContain(partnerChoiceText);
      vi.advanceTimersByTime(250);
      pressKey('Enter');
    }

    // 5) Reabrir en el guess del sexto encuentro -> POST -> FEEDBACK
    const sixthGuessMatch: MatchRecord = {
      ...baseRandomMatch,
      encounters: baseRandomMatch.encounters.map((enc, idx) => {
        const fakeRounds = Array.from({ length: enc.roundsTotal }, (_, r) => ({
          round: r + 1,
          studentChoice: 'cooperate' as const,
          partnerChoice: 'cooperate' as const,
          studentPoints: 3 as const,
          partnerPoints: 3 as const,
          betrayal: false,
        }));
        return {
          ...enc,
          rounds: fakeRounds,
          guess: idx < 5 ? enc.style : null,
        };
      }),
    };
    const sixthApi = createMockApi({
      users: [user],
      activeUserId: user.id,
      matches: [sixthGuessMatch],
    });
    (window as unknown as { trustLoopApi: TrustLoopApi }).trustLoopApi = sixthApi;

    // Simular cierre y reapertura en el guess del sexto encuentro
    act(() => {
      root.unmount();
    });
    root = ReactDOM.createRoot(container);

    await act(async () => {
      root.render(
        <App stateOptions={{ initialScreen: 'MENU', splashDurationMs: 10 }} />,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain('Compañero 6 de 6');
    expect(container.textContent).toContain('Ronda 5');
    clickButtonByText(container, 'Continuar');

    expect(container.textContent).toContain('encuentro terminado');
    expect(container.textContent).toContain('Terminar partida');
    clickButtonByText(container, 'Impredecible');
    vi.advanceTimersByTime(250);
    clickButtonByText(container, 'Terminar partida');
    await act(async () => {
      await Promise.resolve();
    });

    // Llega a POST
    expect(container.textContent).toContain('TERMINASTE LA PARTIDA');
    // Completar POST y llegar a FEEDBACK
    const scales = container.querySelectorAll('.likert-options');
    const moodBtn = scales[0]?.querySelectorAll('button')[3];
    const stressBtn = scales[1]?.querySelectorAll('button')[1];
    act(() => {
      moodBtn?.click();
      stressBtn?.click();
    });
    await act(async () => {
      clickButtonByText(container, 'Ver retroalimentación');
    });
    expect(container.textContent).toContain('RESULTADOS');
    expect(container.textContent).toContain('Ver resultados completos');
    expect(container.textContent).not.toContain('Puntaje individual');
  });

  it('controla teclado estricto: C/P solo en decide, Enter/Espacio sin doble disparo con botón enfocado, guess exige selección y audio se actualiza al instante', async () => {
    const initialMatch = createMatch(
      3141,
      { mood: 4, stress: 2 },
      '2026-11-17T10:00:00.000Z',
      'match-keyboard-strict',
    );
    const saveCheckpoint = vi.fn(async () => {});
    const onExitToMenu = vi.fn();

    await act(async () => {
      root.render(
        <GameScreen
          match={initialMatch}
          onExitToMenu={onExitToMenu}
          onSaveCheckpoint={saveCheckpoint}
        />,
      );
    });

    // C y P no hacen nada en intro
    vi.advanceTimersByTime(250);
    pressKey('c');
    pressKey('p');
    expect(container.textContent).toContain('Empezar a jugar');
    expect(saveCheckpoint).toHaveBeenCalledTimes(0);

    // Con el botón Pausar enfocado, Enter/Espacio no debe iniciar el encuentro
    const pauseBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Pausar y salir al menú'),
    )!;
    pauseBtn.focus();
    vi.advanceTimersByTime(250);
    pressKey('Enter', { target: pauseBtn });
    expect(container.textContent).toContain('Empezar a jugar');

    // Con Empezar a jugar enfocado, Enter avanza solo a decide (sin doble acción)
    const startBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Empezar a jugar'),
    )!;
    startBtn.focus();
    vi.advanceTimersByTime(250);
    pressKey('Enter', { target: startBtn });
    expect(container.textContent).toContain('¿Qué decides en esta ronda?');
    expect(saveCheckpoint).toHaveBeenCalledTimes(0);

    // Enter y Espacio no deciden en decide cuando no hay botón enfocado
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    pressKey(' ');
    expect(saveCheckpoint).toHaveBeenCalledTimes(0);

    // Completar las 6 rondas verificando que C/P no actúan en result
    for (let r = 1; r <= 6; r += 1) {
      vi.advanceTimersByTime(250);
      pressKey('c');
      expect(saveCheckpoint).toHaveBeenCalledTimes(r);

      // En result, C y P no deben hacer nada
      vi.advanceTimersByTime(250);
      pressKey('c');
      pressKey('p');
      expect(saveCheckpoint).toHaveBeenCalledTimes(r);

      vi.advanceTimersByTime(250);
      pressKey(' ');
    }

    // En guess, Enter sin opción elegida no confirma ni guarda checkpoint
    expect(container.textContent).toContain('encuentro terminado');
    vi.advanceTimersByTime(250);
    pressKey('Enter');
    expect(saveCheckpoint).toHaveBeenCalledTimes(6);
    expect(container.textContent).toContain('encuentro terminado');

    // Enfocar una tarjeta de estilo y pulsar Enter: primero selecciona, segundo Enter confirma
    const firstStyleBtn = Array.from(
      container.querySelectorAll('[role="radio"]'),
    )[0] as HTMLButtonElement;
    firstStyleBtn.focus();
    vi.advanceTimersByTime(250);
    pressKey('Enter', { target: firstStyleBtn });
    expect(firstStyleBtn.getAttribute('aria-checked')).toBe('true');
    expect(saveCheckpoint).toHaveBeenCalledTimes(6);

    vi.advanceTimersByTime(250);
    pressKey('Enter', { target: firstStyleBtn });
    expect(saveCheckpoint).toHaveBeenCalledTimes(7);

    // Verificar en App + Settings que volumen y silencio se aplican al instante en soundEngine
    act(() => {
      root.unmount();
    });
    root = ReactDOM.createRoot(container);

    const user: UserProfile = {
      id: 'u1',
      name: 'Sofía',
      createdAt: '2026-11-17T09:00:00.000Z',
      lastActiveAt: '2026-11-17T09:00:00.000Z',
    };
    const settingsApi = createMockApi({
      users: [user],
      activeUserId: user.id,
      settings: { audioEnabled: true, audioVolume: 0.7 },
    });
    (window as unknown as { trustLoopApi: TrustLoopApi }).trustLoopApi =
      settingsApi;

    await act(async () => {
      root.render(
        <App
          stateOptions={{ initialScreen: 'SETTINGS', splashDurationMs: 10 }}
        />,
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(soundEngine.getConfig()).toEqual({ enabled: true, volume: 0.7 });
    const soundToggle = container.querySelector(
      'button[role="switch"]',
    ) as HTMLButtonElement;
    await act(async () => {
      soundToggle.click();
      await Promise.resolve();
    });
    expect(soundEngine.getConfig().enabled).toBe(false);

    // Volver a activar sonido y cambiar volumen a 0.35
    await act(async () => {
      soundToggle.click();
      await Promise.resolve();
    });
    const slider = container.querySelector(
      'input[type="range"]',
    ) as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      setter?.call(slider, '0.35');
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
      await Promise.resolve();
    });
    expect(soundEngine.getConfig()).toEqual({ enabled: true, volume: 0.35 });
  });
});
