// @vitest-environment jsdom
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyRound,
  completeMatch,
  createMatch,
  recordGuess,
} from '../../src/logic/index';
import { App } from '../../src/renderer/App';
import { ConfirmDialog } from '../../src/renderer/components/ConfirmDialog';
import { LikertScale } from '../../src/renderer/components/LikertScale';
import { FeedbackScreen } from '../../src/renderer/screens/FeedbackScreen';
import { GuideScreen } from '../../src/renderer/screens/GuideScreen';
import { RecordsScreen } from '../../src/renderer/screens/RecordsScreen';
import { UserSelectScreen } from '../../src/renderer/screens/UserSelectScreen';
import type {
  MatchRecord,
  TrustLoopApi,
  UserProfile,
  UserSettings,
  UsersData,
} from '../../src/shared/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function createMockApi(initial?: {
  users?: UserProfile[];
  activeUserId?: string | null;
  settings?: Partial<UserSettings>;
  matches?: MatchRecord[];
}): { api: TrustLoopApi; spies: { discardMatch: ReturnType<typeof vi.fn> } } {
  let users: UserProfile[] = initial?.users ? [...initial.users] : [];
  let activeUserId: string | null = initial?.activeUserId ?? null;
  let settings: UserSettings = {
    version: 1,
    highContrast: false,
    textSize: 'normal',
    reduceMotion: false,
    audioEnabled: true,
    audioVolume: 0.7,
    hasSeenGuide: false,
    ...initial?.settings,
  };
  let matches: MatchRecord[] = initial?.matches ? [...initial.matches] : [];

  const discardMatchSpy = vi.fn(async () => {
    matches = matches.filter((m) => m.status !== 'in_progress');
    return [...matches];
  });

  const api: TrustLoopApi = {
    getUsers: vi.fn(async (): Promise<UsersData> => ({
      version: 1,
      activeUserId,
      users: [...users],
    })),
    getActiveUser: vi.fn(async () => {
      return users.find((u) => u.id === activeUserId) ?? null;
    }),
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
    discardMatch: discardMatchSpy,
    getStoragePath: vi.fn(async () => 'C:\\temp\\TrustLoop'),
  };

  return { api, spies: { discardMatch: discardMatchSpy } };
}

function buildCompletedMatch(): MatchRecord {
  let match = createMatch(
    12345,
    { mood: 3, stress: 3 },
    '2026-11-16T10:15:00.000Z',
    'match-completed-1',
  );
  for (const enc of match.encounters) {
    for (let r = 1; r <= enc.roundsTotal; r += 1) {
      const choice = r % 3 === 0 ? 'protect' : 'cooperate';
      match = applyRound(match, enc.index, choice);
    }
    match = recordGuess(
      match,
      enc.index,
      enc.index === 4 ? 'unsure' : enc.style,
    );
  }
  return completeMatch(match, { mood: 4, stress: 2 }, '2026-11-16T10:30:00.000Z');
}

function clickButtonByText(container: HTMLElement, text: string): HTMLButtonElement {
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

describe('Interfaz base TrustLoop (jsdom)', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
    document.documentElement.removeAttribute('data-contrast');
    document.documentElement.removeAttribute('data-text-size');
    document.documentElement.removeAttribute('data-reduce-motion');
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('recorre SPLASH -> crear perfil -> MENU -> GUIDE -> PRE -> GAME -> MENU con Continuar y descarte', async () => {
    vi.useFakeTimers();
    const { api, spies } = createMockApi();
    window.trustLoopApi = api;

    await act(async () => {
      root.render(<App stateOptions={{ splashDurationMs: 500 }} />);
    });
    expect(container.textContent).toContain('Cargando perfiles y ajustes');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(container.textContent).toContain('SELECCIÓN DE PERFIL');

    // Crear perfil
    const input = container.querySelector('input[type="text"]') as HTMLInputElement;
    expect(input).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!;
      setter.call(input, 'Ana López');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      clickButtonByText(container, 'Crear perfil');
    });
    expect(container.textContent).toContain('Cambiar usuario · Ana López');
    expect(container.textContent).not.toContain('no mide la personalidad');

    // Jugar por primera vez -> GUIDE (3 pasos)
    await act(async () => {
      clickButtonByText(container, 'Jugar');
    });
    expect(container.textContent).toContain('Paso 1 de 3');

    await act(async () => {
      clickButtonByText(container, 'Siguiente');
    });
    expect(container.textContent).toContain('Paso 2 de 3');

    await act(async () => {
      clickButtonByText(container, 'Siguiente');
    });
    expect(container.textContent).toContain('Paso 3 de 3');

    await act(async () => {
      clickButtonByText(container, 'Empezar a jugar');
    });
    expect(container.textContent).toContain('ANTES DE EMPEZAR');

    // Volver al menú desde PRE sin crear partida
    await act(async () => {
      clickButtonByText(container, 'Volver al menú');
    });
    expect(container.textContent).toContain('Cambiar usuario · Ana López');
    expect(container.textContent).not.toContain('no mide la personalidad');
    expect(container.textContent).not.toContain('Continuar');

    // Jugar ahora va directo a PRE porque ya vio la guía
    await act(async () => {
      clickButtonByText(container, 'Jugar');
    });
    expect(container.textContent).toContain('ANTES DE EMPEZAR');

    // Responder ambas escalas Likert y empezar
    const radiogroups = container.querySelectorAll('[role="radiogroup"]');
    expect(radiogroups).toHaveLength(2);
    await act(async () => {
      (radiogroups[0].querySelectorAll('[role="radio"]')[2] as HTMLButtonElement).click();
      (radiogroups[1].querySelectorAll('[role="radio"]')[1] as HTMLButtonElement).click();
    });
    await act(async () => {
      clickButtonByText(container, 'Empezar a jugar');
    });
    expect(container.textContent).toContain('Pausar y salir al menú');

    // Pausar y salir al menú -> aparece Continuar con Compañero 1 de 6 · Ronda 1
    await act(async () => {
      clickButtonByText(container, 'Pausar y salir al menú');
    });
    expect(container.textContent).toContain('Continuar');
    expect(container.textContent).toContain('Compañero 1 de 6');
    expect(container.textContent).toContain('Ronda 1');

    // Pulsar Jugar con partida en curso abre el diálogo modal y llama a discardMatch
    await act(async () => {
      clickButtonByText(container, 'Jugar');
    });
    expect(container.textContent).toContain('Empezar una partida nueva');
    await act(async () => {
      clickButtonByText(container, 'Descartar y empezar');
    });
    expect(spies.discardMatch).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('ANTES DE EMPEZAR');
  });

  it('aplica ajustes al instante en el DOM raíz y permite ir y volver de GUIDE desde SETTINGS', async () => {
    const { api } = createMockApi({
      users: [
        {
          id: 'u1',
          name: 'Sofía',
          createdAt: '2026-11-16T09:00:00.000Z',
          lastActiveAt: '2026-11-16T09:00:00.000Z',
        },
      ],
      activeUserId: 'u1',
    });
    window.trustLoopApi = api;

    await act(async () => {
      root.render(<App stateOptions={{ initialScreen: 'SETTINGS' }} />);
    });

    const switches = container.querySelectorAll('[role="switch"]');
    // switches: [0]=Sonido, [1]=Alto contraste, [2]=Reducir movimiento
    expect(switches).toHaveLength(3);

    const slider = container.querySelector('input[type="range"]') as HTMLInputElement;
    expect(slider.disabled).toBe(false);

    // Apagar sonido -> deshabilita volumen
    await act(async () => {
      (switches[0] as HTMLButtonElement).click();
    });
    expect(slider.disabled).toBe(true);

    // Activar alto contraste
    await act(async () => {
      (switches[1] as HTMLButtonElement).click();
    });
    expect(document.documentElement.getAttribute('data-contrast')).toBe('high');

    // Cambiar tamaño de texto a Grande
    await act(async () => {
      clickButtonByText(container, 'Grande');
    });
    expect(document.documentElement.getAttribute('data-text-size')).toBe('large');

    // Activar reducir movimiento
    await act(async () => {
      (switches[2] as HTMLButtonElement).click();
    });
    expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('true');

    // Ver instrucciones -> GUIDE -> Volver al menú regresa a SETTINGS
    await act(async () => {
      clickButtonByText(container, 'Ver instrucciones');
    });
    expect(container.textContent).toContain('INSTRUCCIONES');

    await act(async () => {
      clickButtonByText(container, 'Volver al menú');
    });
    expect(container.textContent).toContain('CONFIGURACIÓN');
  });

  it('atrapa el foco y cierra con Escape en ConfirmDialog', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const outsideBtn = document.createElement('button');
    outsideBtn.textContent = 'Fuera';
    document.body.appendChild(outsideBtn);
    outsideBtn.focus();

    act(() => {
      root.render(
        <ConfirmDialog
          open
          title="Eliminar perfil"
          message="¿Confirmar?"
          confirmLabel="Eliminar"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />,
      );
    });

    const dialog = container.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();

    const dialogButtons = Array.from(dialog.querySelectorAll('button'));
    expect(document.activeElement).toBe(dialogButtons[0]);

    // Tab en el último botón vuelve al primero
    dialogButtons[1].focus();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(dialogButtons[0]);

    // Escape cierra
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
    outsideBtn.remove();
  });

  it('opera LikertScale con las teclas 1 a 5 y flechas', () => {
    function Harness() {
      const [val, setVal] = React.useState<number | null>(null);
      return (
        <LikertScale
          title="Estado de ánimo"
          value={val}
          minLabel="1 · Muy bajo"
          maxLabel="5 · Muy bueno"
          onChange={setVal}
        />
      );
    }

    act(() => {
      root.render(<Harness />);
    });

    const radios = container.querySelectorAll('[role="radio"]');
    expect(radios).toHaveLength(5);

    act(() => {
      radios[0].dispatchEvent(
        new KeyboardEvent('keydown', { key: '4', bubbles: true }),
      );
    });
    expect(radios[3].getAttribute('aria-checked')).toBe('true');

    act(() => {
      radios[3].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
    });
    expect(radios[4].getAttribute('aria-checked')).toBe('true');
  });

  it('renderiza RECORDS y FEEDBACK con una partida completada y oculta estilos en partidas en curso', () => {
    const completed = buildCompletedMatch();
    const inProgress = createMatch(
      999,
      { mood: 2, stress: 4 },
      '2026-11-17T09:40:00.000Z',
      'match-active-1',
    );

    const onOpenFeedback = vi.fn();
    act(() => {
      root.render(
        <RecordsScreen
          matches={[inProgress, completed]}
          onBack={vi.fn()}
          onOpenFeedback={onOpenFeedback}
        />,
      );
    });

    expect(container.textContent).toContain('Resumen de partidas');
    expect(container.textContent).toContain('EN CURSO');
    expect(container.textContent).toContain('COMPLETADA');

    // Abrir detalle de la partida en curso -> no revela estilos
    const rows = container.querySelectorAll('tbody tr');
    act(() => {
      (rows[0] as HTMLTableRowElement).click();
    });
    expect(container.textContent).toContain('VER AVANCE · DETALLE');
    expect(container.textContent).not.toContain('Ver retroalimentación');

    // Volver a la lista y abrir la completada
    act(() => {
      clickButtonByText(container, 'Volver a la lista');
    });
    const rowsAgain = container.querySelectorAll('tbody tr');
    act(() => {
      (rowsAgain[1] as HTMLTableRowElement).click();
    });
    expect(container.textContent).toContain('Ver retroalimentación');
    act(() => {
      clickButtonByText(container, 'Ver retroalimentación');
    });
    expect(onOpenFeedback).toHaveBeenCalledWith(completed);

    // Renderizar FeedbackScreen (entra por el resumen)
    act(() => {
      root.render(
        <FeedbackScreen
          match={completed}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });
    expect(container.textContent).toContain('RESULTADOS');
    expect(container.textContent).toContain('Nivel de cooperación');
    expect(container.textContent).toContain('Respuesta ante una traición');
    expect(container.textContent).toContain('Ver resultados completos');
    expect(container.textContent).not.toContain('Puntaje individual');

    // Pasar a la vista completa
    act(() => {
      clickButtonByText(container, 'Ver resultados completos');
    });
    expect(container.textContent).toContain('Puntaje individual');
    expect(container.textContent).toContain('Puntaje grupal');
    expect(container.textContent).toContain('Estilos identificados: 5 de 6');

    // Desplegar detalle por ronda
    act(() => {
      clickButtonByText(container, 'Ver detalle por ronda');
    });
    expect(container.textContent).toContain('R1:');

    // Volver al resumen
    act(() => {
      clickButtonByText(container, 'Volver');
    });
    expect(container.textContent).toContain('Ver resultados completos');
    expect(container.textContent).not.toContain('Puntaje individual');
  });

  it('muestra conteo de partidas en USER_SELECT, Anterior deshabilitado en GUIDE paso 1 y tarjeta alert en FEEDBACK con cooperación baja', () => {
    act(() => {
      root.render(
        <UserSelectScreen
          users={[
            {
              id: 'u-3',
              name: 'Sofía Herrera',
              createdAt: '2026-11-16T09:00:00.000Z',
              lastActiveAt: '2026-11-17T09:40:00.000Z',
              matchCount: 3,
            },
            {
              id: 'u-1',
              name: 'Tomás Quispe',
              createdAt: '2026-11-16T09:00:00.000Z',
              lastActiveAt: '2026-11-16T15:05:00.000Z',
              matchCount: 1,
            },
            {
              id: 'u-0',
              name: '2026-0412',
              createdAt: '2026-11-16T09:00:00.000Z',
              lastActiveAt: '2026-11-16T15:05:00.000Z',
              matchCount: 0,
            },
          ]}
          activeUserId="u-3"
          errorMessage={null}
          onSelectProfile={vi.fn().mockResolvedValue(undefined)}
          onCreateOrEnterProfile={vi.fn().mockResolvedValue({ ok: true })}
          onDeleteProfile={vi.fn().mockResolvedValue(undefined)}
        />,
      );
    });

    expect(container.textContent).toContain('3 partidas');
    expect(container.textContent).toContain('1 partida');
    expect(container.textContent).toContain('Sin partidas aún');
    expect(container.querySelector('.user-select-continue-btn')).not.toBeNull();

    act(() => {
      root.render(<GuideScreen onBack={vi.fn()} onFinish={vi.fn().mockResolvedValue(undefined)} />);
    });
    const prevBtn = container.querySelector('.guide-prev-btn') as HTMLButtonElement;
    expect(prevBtn).not.toBeNull();
    expect(prevBtn.disabled).toBe(true);

    let lowCoop = createMatch(12345, { mood: 3, stress: 3 }, '2026-11-16T10:15:00.000Z');
    for (const enc of lowCoop.encounters) {
      for (let r = 1; r <= enc.roundsTotal; r += 1) {
        lowCoop = applyRound(lowCoop, enc.index, 'protect');
      }
      lowCoop = recordGuess(lowCoop, enc.index, 'unsure');
    }
    const lowCompleted = completeMatch(lowCoop, { mood: 3, stress: 3 }, '2026-11-16T10:30:00.000Z');

    act(() => {
      root.render(
        <FeedbackScreen
          match={lowCompleted}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });
    expect(container.querySelector('.feedback-card--summary-alert')).not.toBeNull();
    expect(container.querySelector('.feedback-card--summary-teal')).not.toBeNull();
    act(() => {
      clickButtonByText(container, 'Ver resultados completos');
    });
    expect(container.querySelector('.feedback-card--alert')).not.toBeNull();
  });

  it('inicia FEEDBACK siempre en resumen tras abrir desde RECORDS o tras Jugar otra partida y completar POST', async () => {
    const completed1 = buildCompletedMatch();
    let second = createMatch(
      67890,
      { mood: 2, stress: 4 },
      '2026-11-17T10:00:00.000Z',
      'match-completed-2',
    );
    for (const enc of second.encounters) {
      for (let r = 1; r <= enc.roundsTotal; r += 1) {
        second = applyRound(second, enc.index, 'protect');
      }
      second = recordGuess(second, enc.index, 'unsure');
    }
    const completed2 = completeMatch(
      second,
      { mood: 3, stress: 3 },
      '2026-11-17T10:20:00.000Z',
    );

    // Partida en curso ya en el último encuentro terminado? No, iniciamos en RECORDS con 2 partidas completadas
    const { api } = createMockApi({
      users: [
        {
          id: 'u1',
          name: 'Sofía',
          createdAt: '2026-11-16T09:00:00.000Z',
          lastActiveAt: '2026-11-17T10:20:00.000Z',
        },
      ],
      activeUserId: 'u1',
      settings: { hasSeenGuide: true },
      matches: [completed2, completed1],
    });
    window.trustLoopApi = api;

    await act(async () => {
      root.render(<App stateOptions={{ initialScreen: 'RECORDS' }} />);
    });

    // Abrir primera partida desde RECORDS -> debe iniciar en resumen
    const rows = container.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    await act(async () => {
      (rows[0] as HTMLTableRowElement).click();
    });
    await act(async () => {
      clickButtonByText(container, 'Ver retroalimentación');
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
    expect(container.textContent).toContain('Ver resultados completos');

    // Pasar a vista completa y volver al menú
    await act(async () => {
      clickButtonByText(container, 'Ver resultados completos');
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(5);
    await act(async () => {
      clickButtonByText(container, 'Volver al menú');
    });
    expect(container.textContent).toContain('Ver avance');

    // Ir de nuevo a RECORDS y abrir otra partida -> debe arrancar otra vez en resumen
    await act(async () => {
      clickButtonByText(container, 'Ver avance');
    });
    const rowsAgain = container.querySelectorAll('tbody tr');
    await act(async () => {
      (rowsAgain[1] as HTMLTableRowElement).click();
    });
    await act(async () => {
      clickButtonByText(container, 'Ver retroalimentación');
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
    expect(container.textContent).toContain('Ver resultados completos');

    // Pasar a completa y pulsar Jugar otra partida -> va a PRE
    await act(async () => {
      clickButtonByText(container, 'Ver resultados completos');
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(5);
    await act(async () => {
      clickButtonByText(container, 'Jugar otra partida');
    });
    expect(container.textContent).toContain('ANTES DE EMPEZAR');
  });
});
