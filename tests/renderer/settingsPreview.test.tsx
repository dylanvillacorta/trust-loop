// @vitest-environment jsdom
import React, { act, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsScreen } from '../../src/renderer/screens/SettingsScreen';
import type { UserSettings } from '../../src/shared/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const DEFAULT_SETTINGS: UserSettings = {
  version: 1,
  highContrast: false,
  textSize: 'normal',
  reduceMotion: false,
  audioEnabled: true,
  audioVolume: 0.7,
  hasSeenGuide: true,
};

function SettingsHarness(): React.ReactElement {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const handleUpdate = async (patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  return (
    <SettingsScreen
      settings={settings}
      onUpdateSettings={handleUpdate}
      onOpenGuide={vi.fn()}
      onBack={vi.fn()}
    />
  );
}

describe('SettingsPreview', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('muestra la tarjeta de vista previa con botones no enfocables', async () => {
    await act(async () => {
      root.render(<SettingsHarness />);
    });

    const preview = container.querySelector<HTMLElement>(
      'section[aria-label="Vista previa"]',
    );
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain('¿Qué decides en esta ronda?');
    expect(preview?.textContent).toContain('Ambos cooperan: tú 3 · el otro 3');

    const buttons = Array.from(
      preview?.querySelectorAll('button') ?? [],
    );
    expect(buttons).toHaveLength(2);
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Cooperar',
      'Protegerme',
    ]);

    for (const btn of buttons) {
      expect(btn.disabled).toBe(true);
      expect(btn.tabIndex).toBe(-1);
    }

    const actionsGroup = preview?.querySelector('.settings-preview-actions');
    expect(actionsGroup?.getAttribute('aria-hidden')).toBe('true');
  });

  it('refleja al instante alto contraste y tamaño de texto al alternarlos', async () => {
    await act(async () => {
      root.render(<SettingsHarness />);
    });

    const preview = container.querySelector<HTMLElement>(
      'section[aria-label="Vista previa"]',
    );
    expect(preview?.dataset.highContrast).toBe('false');
    expect(preview?.dataset.textSize).toBe('normal');

    const contrastSwitch = container.querySelector<HTMLButtonElement>(
      'button[role="switch"][aria-labelledby]',
    );
    const switches = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[role="switch"]'),
    );
    // Orden en SettingsScreen: Sonido (0), Alto contraste (1), Reducir movimiento (2)
    const highContrastToggle = switches[1] ?? contrastSwitch;
    expect(highContrastToggle).toBeDefined();

    await act(async () => {
      highContrastToggle?.click();
    });

    expect(preview?.dataset.highContrast).toBe('true');

    const largeTextBtn = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent?.trim() === 'Grande');
    expect(largeTextBtn).toBeDefined();

    await act(async () => {
      largeTextBtn?.click();
    });

    expect(preview?.dataset.textSize).toBe('large');
  });
});
