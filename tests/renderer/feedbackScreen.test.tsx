// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyRound,
  completeMatch,
  createMatch,
  recordGuess,
  selectFeedback,
} from '../../src/logic/index';
import { FeedbackScreen } from '../../src/renderer/screens/FeedbackScreen';
import type { MatchRecord } from '../../src/shared/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function buildMatch(options: {
  cooperateAll?: boolean;
  cooperateCount?: number;
  withBetrayal?: boolean;
  matchId?: string;
}): MatchRecord {
  let match = createMatch(
    20260417,
    { mood: 3, stress: 3 },
    '2026-11-17T09:00:00.000Z',
    options.matchId,
  );
  let remainingCoops = options.cooperateCount ?? 0;

  for (const enc of match.encounters) {
    for (let r = 1; r <= enc.roundsTotal; r += 1) {
      let choice: 'cooperate' | 'protect' = 'protect';
      if (options.cooperateAll) {
        choice = 'cooperate';
      } else if (options.cooperateCount !== undefined) {
        if (remainingCoops > 0) {
          choice = 'cooperate';
          remainingCoops -= 1;
        }
      } else if (options.withBetrayal && r === 1) {
        choice = 'cooperate';
      }
      match = applyRound(match, enc.index, choice);
    }
    match = recordGuess(match, enc.index, enc.style);
  }
  return completeMatch(match, { mood: 4, stress: 2 }, '2026-11-17T09:20:00.000Z');
}

function findButtonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.trim().includes(text),
  );
  if (!button) {
    throw new Error(`No se encontró el botón "${text}"`);
  }
  return button;
}

function clickButtonByText(container: HTMLElement, text: string): void {
  findButtonByText(container, text).click();
}

describe('FeedbackScreen — vista resumen y vista completa', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('entra por el resumen en caso normal, muestra 2 tarjetas y 1 mensaje, gestiona foco y permite ir a completa y volver', () => {
    const match = buildMatch({ cooperateAll: true, matchId: 'match-normal' });
    const expectedMsg = selectFeedback(match).cooperation;
    const onBackToMenu = vi.fn();
    const onPlayAgain = vi.fn();

    act(() => {
      root.render(
        <FeedbackScreen
          match={match}
          onBackToMenu={onBackToMenu}
          onPlayAgain={onPlayAgain}
        />,
      );
    });

    // Vista resumen inicial
    expect(container.textContent).toContain('RESULTADOS');
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
    expect(container.querySelector('.feedback-card--yellow')).not.toBeNull();
    expect(container.querySelector('.feedback-card--summary-teal')).not.toBeNull();
    expect(container.textContent).toContain('Nivel de cooperación');
    expect(container.textContent).toContain('Respuesta ante una traición');
    expect(container.textContent).toContain(expectedMsg);
    expect(container.textContent).not.toContain('Puntaje individual');

    // Semántica accesible en tarjetas de resumen
    const summaryGroup = container.querySelector('[role="group"][aria-label="Indicadores principales"]');
    expect(summaryGroup).not.toBeNull();
    const cards = container.querySelectorAll('section.feedback-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].getAttribute('aria-label')).toContain('Nivel de cooperación: 100 % (nivel alto)');
    expect(cards[1].getAttribute('aria-label')).toContain('Respuesta ante una traición:');

    // Botones en resumen
    act(() => {
      clickButtonByText(container, 'Volver al menú');
      clickButtonByText(container, 'Jugar otra partida');
    });
    expect(onBackToMenu).toHaveBeenCalledTimes(1);
    expect(onPlayAgain).toHaveBeenCalledTimes(1);

    // Enter con foco fuera de botones abre vista completa y mueve foco a Volver
    (document.activeElement as HTMLElement | null)?.blur?.();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(5);
    expect(container.textContent).toContain('Puntaje individual');
    expect(container.textContent).toContain('Volver');
    const headerBack = container.querySelector('.screen-header-left button') as HTMLButtonElement;
    expect(headerBack.textContent?.trim()).toBe('Volver');
    expect(document.activeElement).toBe(headerBack);

    // Botones en completa
    act(() => {
      clickButtonByText(container, 'Volver al menú');
      clickButtonByText(container, 'Jugar otra partida');
    });
    expect(onBackToMenu).toHaveBeenCalledTimes(2);
    expect(onPlayAgain).toHaveBeenCalledTimes(2);

    // Volver regresa al resumen y deja el foco en el primer control (Volver al menú)
    act(() => {
      headerBack.click();
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
    expect(container.textContent).toContain('Ver resultados completos');
    const summaryBack = container.querySelector('.screen-header-left button') as HTMLButtonElement;
    expect(summaryBack.textContent?.trim()).toBe('Volver al menú');
    expect(document.activeElement).toBe(summaryBack);
  });

  it('no dispara Ver resultados completos con Enter si el foco está en un botón del resumen', () => {
    const match = buildMatch({ cooperateAll: true, matchId: 'match-enter-focus' });

    act(() => {
      root.render(
        <FeedbackScreen
          match={match}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });

    const backBtn = findButtonByText(container, 'Volver al menú');
    backBtn.focus();
    expect(document.activeElement).toBe(backBtn);
    act(() => {
      backBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);

    const playAgainBtn = findButtonByText(container, 'Jugar otra partida');
    playAgainBtn.focus();
    expect(document.activeElement).toBe(playAgainBtn);
    act(() => {
      playAgainBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);

    const completeBtn = findButtonByText(container, 'Ver resultados completos');
    completeBtn.focus();
    expect(document.activeElement).toBe(completeBtn);
    act(() => {
      completeBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    // El listener global no debe dispararse cuando el foco ya está en el botón (lo maneja el clic nativo)
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
  });

  it('muestra tono salmón con borde rojo, sin datos de traición y etiqueta accesible cuando la cooperación es baja y no hubo traiciones', () => {
    const lowNoBetrayal = buildMatch({ cooperateAll: false, matchId: 'match-low' });

    act(() => {
      root.render(
        <FeedbackScreen
          match={lowNoBetrayal}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('.feedback-card--summary-alert')).not.toBeNull();
    expect(container.querySelector('.feedback-card--summary-teal')).not.toBeNull();
    expect(container.textContent).toContain('0 %');
    expect(container.textContent).toContain('—');
    expect(container.textContent).toContain('No hubo traiciones con respuesta en esta partida.');

    const cards = container.querySelectorAll('section.feedback-card');
    expect(cards[0].getAttribute('aria-label')).toContain('Nivel de cooperación: 0 % (nivel bajo)');
    expect(cards[1].getAttribute('aria-label')).toContain('Respuesta ante una traición: sin datos');
  });

  it('muestra respuesta ante una traición con datos (N de M) y aplica el umbral exacto de 33 %', () => {
    // 11 de 33 rondas = 33.33% -> Math.round = 33 % (umbral bajo incluido)
    const atThreshold = buildMatch({ cooperateCount: 11, matchId: 'match-33' });
    // 12 de 33 rondas = 36.36% -> Math.round = 36 % (medio)
    const aboveThreshold = buildMatch({ cooperateCount: 12, matchId: 'match-36' });
    // Con traiciones registradas
    const withBetrayal = buildMatch({ withBetrayal: true, matchId: 'match-betrayal' });

    act(() => {
      root.render(
        <FeedbackScreen
          match={atThreshold}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });
    expect(container.textContent).toContain('33 %');
    expect(container.querySelector('.feedback-card--summary-alert')).not.toBeNull();
    expect(
      container.querySelectorAll('section.feedback-card')[0].getAttribute('aria-label'),
    ).toContain('(nivel bajo)');

    act(() => {
      root.render(
        <FeedbackScreen
          match={aboveThreshold}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });
    expect(container.textContent).toContain('36 %');
    expect(container.querySelector('.feedback-card--yellow')).not.toBeNull();
    expect(
      container.querySelectorAll('section.feedback-card')[0].getAttribute('aria-label'),
    ).toContain('(nivel medio)');

    act(() => {
      root.render(
        <FeedbackScreen
          match={withBetrayal}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });
    const totalBetrayals =
      withBetrayal.metrics.betrayalResponses.cooperated +
      withBetrayal.metrics.betrayalResponses.protected;
    expect(totalBetrayals).toBeGreaterThan(0);
    const expectedBetrayalValue = `${withBetrayal.metrics.betrayalResponses.cooperated} de ${totalBetrayals}`;
    expect(container.textContent).toContain(expectedBetrayalValue);
    expect(container.textContent).toContain('veces volviste a cooperar en la ronda siguiente');
    expect(
      container.querySelectorAll('section.feedback-card')[1].getAttribute('aria-label'),
    ).toContain(`Respuesta ante una traición: ${expectedBetrayalValue}`);
  });

  it('arranca siempre en resumen al cambiar a otra partida aunque la anterior estuviera en vista completa', () => {
    const match1 = buildMatch({ cooperateAll: true, matchId: 'match-1' });
    const match2 = buildMatch({ cooperateAll: false, matchId: 'match-2' });

    act(() => {
      root.render(
        <FeedbackScreen
          match={match1}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });

    act(() => {
      clickButtonByText(container, 'Ver resultados completos');
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(5);

    act(() => {
      root.render(
        <FeedbackScreen
          match={match2}
          onBackToMenu={vi.fn()}
          onPlayAgain={vi.fn()}
        />,
      );
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
    expect(container.textContent).toContain('Ver resultados completos');
    expect(container.textContent).not.toContain('Puntaje individual');
  });
});
