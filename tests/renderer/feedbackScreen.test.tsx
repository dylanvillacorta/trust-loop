// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyRound, completeMatch, createMatch, recordGuess, selectFeedback } from '../../src/logic/index';
import { FeedbackScreen } from '../../src/renderer/screens/FeedbackScreen';
import type { MatchRecord } from '../../src/shared/types';

function buildMatch(options: { cooperateAll: boolean; withBetrayal?: boolean }): MatchRecord {
  let match = createMatch(20260417, { mood: 3, stress: 3 }, '2026-11-17T09:00:00.000Z');
  for (const enc of match.encounters) {
    for (let r = 1; r <= enc.roundsTotal; r += 1) {
      const choice = options.cooperateAll
        ? 'cooperate'
        : options.withBetrayal && r === 1
          ? 'cooperate'
          : 'protect';
      match = applyRound(match, enc.index, choice);
    }
    match = recordGuess(match, enc.index, enc.style);
  }
  return completeMatch(match, { mood: 4, stress: 2 }, '2026-11-17T09:20:00.000Z');
}

function clickButtonByText(container: HTMLElement, text: string): void {
  const button = Array.from(container.querySelectorAll('button')).find((b) =>
    b.textContent?.trim().includes(text),
  );
  if (!button) {
    throw new Error(`No se encontró el botón "${text}"`);
  }
  button.click();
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

  it('entra por el resumen en caso normal, muestra 2 tarjetas y 1 mensaje, y permite ir a completa y volver', () => {
    const match = buildMatch({ cooperateAll: true });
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

    // Botones en resumen
    act(() => {
      clickButtonByText(container, 'Volver al menú');
      clickButtonByText(container, 'Jugar otra partida');
    });
    expect(onBackToMenu).toHaveBeenCalledTimes(1);
    expect(onPlayAgain).toHaveBeenCalledTimes(1);

    // Enter abre vista completa
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(5);
    expect(container.textContent).toContain('Puntaje individual');
    expect(container.textContent).toContain('Volver');

    // Botones en completa
    act(() => {
      clickButtonByText(container, 'Volver al menú');
      clickButtonByText(container, 'Jugar otra partida');
    });
    expect(onBackToMenu).toHaveBeenCalledTimes(2);
    expect(onPlayAgain).toHaveBeenCalledTimes(2);

    // Volver regresa al resumen
    const headerBack = container.querySelector('.screen-header-left button') as HTMLButtonElement;
    expect(headerBack.textContent?.trim()).toBe('Volver');
    act(() => {
      headerBack.click();
    });
    expect(container.querySelectorAll('.feedback-card')).toHaveLength(2);
    expect(container.textContent).toContain('Ver resultados completos');
  });

  it('muestra tono salmón con borde rojo y sin datos de traición cuando la cooperación es baja y no hubo traiciones', () => {
    const lowNoBetrayal = buildMatch({ cooperateAll: false });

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
  });
});
