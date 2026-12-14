import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isValidId, USER_ID_PATTERN, validateMatchRecord } from '../../electron/ipcValidation';
import {
  AtomicStore,
  DEFAULT_USER_SETTINGS,
  resolveCanonicalStoragePath,
  StoreError,
} from '../../electron/storage/atomicStore';
import {
  applyRound,
  completeMatch,
  createMatch,
  recordGuess,
} from '../../src/logic';
import type { EncounterRecord, MatchRecord } from '../../src/shared/types';

function makeValidEncounters(withRoundInFirst = false): EncounterRecord[] {
  const encounters: EncounterRecord[] = [
    {
      index: 1,
      block: 1,
      roundsTotal: 6,
      partnerId: 'alba',
      style: 'always_cooperate',
      randomPlan: null,
      guess: null,
      rounds: withRoundInFirst
        ? [
            {
              round: 1,
              studentChoice: 'cooperate',
              partnerChoice: 'cooperate',
              studentPoints: 3,
              partnerPoints: 3,
              betrayal: false,
            },
          ]
        : [],
    },
    {
      index: 2,
      block: 1,
      roundsTotal: 6,
      partnerId: 'bruno',
      style: 'reciprocal',
      randomPlan: null,
      guess: null,
      rounds: [],
    },
    {
      index: 3,
      block: 1,
      roundsTotal: 6,
      partnerId: 'clara',
      style: 'opportunist',
      randomPlan: null,
      guess: null,
      rounds: [],
    },
    {
      index: 4,
      block: 2,
      roundsTotal: 5,
      partnerId: 'dario',
      style: 'grudger',
      randomPlan: null,
      guess: null,
      rounds: [],
    },
    {
      index: 5,
      block: 2,
      roundsTotal: 5,
      partnerId: 'eva',
      style: 'random',
      randomPlan: ['cooperate', 'protect', 'cooperate', 'protect', 'cooperate'],
      guess: null,
      rounds: [],
    },
    {
      index: 6,
      block: 2,
      roundsTotal: 5,
      partnerId: 'fabian',
      style: 'switcher',
      randomPlan: null,
      guess: null,
      rounds: [],
    },
  ];
  return encounters;
}

function makeMatch(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'match-1',
    startedAt: '2026-12-14T08:00:00.000Z',
    completedAt: null,
    status: 'in_progress',
    seed: 12345,
    pre: { mood: 3, stress: 2 },
    post: null,
    encounters: makeValidEncounters(true),
    metrics: {
      individualScore: 3,
      groupScore: 6,
      groupScoreMax: 6,
      cooperationRate: 1,
      trustWithCooperators: 1,
      betrayalsReceived: 0,
      betrayalResponses: { cooperated: 0, protected: 0 },
      stylesIdentified: 0,
    },
    ...overrides,
  };
}

describe('AtomicStore — Persistencia, perfiles y partidas', () => {
  let tempDir: string;
  let store: AtomicStore;

  beforeEach(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'trustloop-test-'));
    store = new AtomicStore(tempDir);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    delete process.env.TRUSTLOOP_DATA_DIR;
    try {
      await fs.promises.rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignorar si ya fue removido
    }
  });

  it('resuelve %LOCALAPPDATA%/TrustLoop (sin Roaming) y permite redirección con TRUSTLOOP_DATA_DIR', () => {
    delete process.env.TRUSTLOOP_DATA_DIR;
    const canonical = resolveCanonicalStoragePath();
    if (process.platform === 'win32') {
      expect(canonical).toContain('TrustLoop');
      expect(canonical.toLowerCase()).toContain('local');
      expect(canonical.toLowerCase()).not.toContain('roaming');
    }

    const customTarget = path.join(tempDir, 'redirected');
    process.env.TRUSTLOOP_DATA_DIR = customTarget;
    expect(resolveCanonicalStoragePath()).toBe(path.resolve(customTarget));
  });

  it('escenario desde cero: sin carpeta previa inicializa users.json y devuelve valores por defecto', async () => {
    const freshDir = path.join(tempDir, 'nested', 'fresh-store');
    const freshStore = new AtomicStore(freshDir);

    expect(fs.existsSync(freshDir)).toBe(false);
    await freshStore.ensureInitialized();

    expect(fs.existsSync(path.join(freshDir, 'users.json'))).toBe(true);
    const usersData = await freshStore.getUsers();
    expect(usersData).toEqual({ version: 1, activeUserId: null, users: [] });
    expect(await freshStore.getActiveUser()).toBeNull();

    const defaultSettings = await freshStore.getSettings();
    expect(defaultSettings).toEqual(DEFAULT_USER_SETTINGS);
    expect(defaultSettings.hasSeenGuide).toBe(false);
    expect(await freshStore.getMatches()).toEqual([]);
  });

  it('escenario con datos previos: carga usuarios, ajustes y partidas existentes al reiniciar', async () => {
    const alice = await store.createUser('Alice');
    expect(alice.id).toMatch(USER_ID_PATTERN);
    await store.updateSettings({ highContrast: true, textSize: 'large', audioVolume: 0.4 });
    await store.saveCheckpoint(makeMatch({ id: 'match-prev', seed: 999 }));

    const restartedStore = new AtomicStore(tempDir);
    await restartedStore.ensureInitialized();

    const active = await restartedStore.getActiveUser();
    expect(active?.id).toBe(alice.id);
    expect(active?.name).toBe('Alice');

    const settings = await restartedStore.getSettings();
    expect(settings.highContrast).toBe(true);
    expect(settings.textSize).toBe('large');
    expect(settings.audioVolume).toBe(0.4);
    expect(settings.hasSeenGuide).toBe(false);

    const matches = await restartedStore.getMatches();
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe('match-prev');
    expect(matches[0].seed).toBe(999);
  });

  it('reingreso del mismo perfil: coincide sin distinguir mayúsculas ni espacios extremos y no duplica', async () => {
    const created = await store.createUser('María López');
    await store.updateSettings({ reduceMotion: true });

    await store.createUser('Otro Estudiante');
    expect((await store.getUsers()).users).toHaveLength(2);

    const reentered = await store.createUser('  maría lópez  ');
    expect(reentered.id).toBe(created.id);
    expect(reentered.name).toBe('María López');

    const usersData = await store.getUsers();
    expect(usersData.users).toHaveLength(2);
    expect(usersData.activeUserId).toBe(created.id);
    expect((await store.getSettings()).reduceMotion).toBe(true);
  });

  it('aísla completamente ajustes y partidas entre dos perfiles y conserva claves existentes al actualizar', async () => {
    const est1 = await store.createUser('Estudiante 1');
    const est2 = await store.createUser('Estudiante 2');

    await store.selectUser(est1.id);
    await store.updateSettings({
      highContrast: true,
      textSize: 'large',
      audioEnabled: false,
      audioVolume: 0.2,
    });
    const afterPartial = await store.updateSettings({ hasSeenGuide: true });
    expect(afterPartial).toEqual({
      version: 1,
      highContrast: true,
      textSize: 'large',
      reduceMotion: false,
      audioEnabled: false,
      audioVolume: 0.2,
      hasSeenGuide: true,
    });

    await store.saveCheckpoint(makeMatch({ id: 'm-est1', seed: 101 }));

    await store.selectUser(est2.id);
    expect(await store.getSettings()).toEqual(DEFAULT_USER_SETTINGS);
    expect(await store.getMatches()).toEqual([]);

    await store.updateSettings({ hasSeenGuide: true, audioVolume: 0.9 });
    await store.saveCheckpoint(
      makeMatch({
        id: 'm-est2',
        status: 'completed',
        completedAt: '2026-12-14T09:00:00.000Z',
        post: { mood: 4, stress: 1 },
      })
    );

    await store.selectUser(est1.id);
    const est1Settings = await store.getSettings();
    expect(est1Settings.highContrast).toBe(true);
    expect(est1Settings.audioEnabled).toBe(false);
    expect(est1Settings.hasSeenGuide).toBe(true);

    const est1Matches = await store.getMatches();
    expect(est1Matches.map((m) => m.id)).toEqual(['m-est1']);
  });

  it('soporta escrituras concurrentes rápidas sin corrupción ni archivos .tmp residuales', async () => {
    const user = await store.createUser('Concurrencia');

    const settingsPromises = Array.from({ length: 15 }, (_, idx) =>
      store.updateSettings({
        audioVolume: idx / 14,
        highContrast: idx % 2 === 0,
      })
    );
    const checkpointPromises = Array.from({ length: 8 }, (_, idx) =>
      store.saveCheckpoint(
        makeMatch({
          id: 'match-concurrent',
          seed: idx + 1,
        })
      )
    );

    await Promise.all([...settingsPromises, ...checkpointPromises]);

    const userDir = path.join(tempDir, 'users', user.id);
    const files = await fs.promises.readdir(userDir);
    expect(files.filter((f) => f.endsWith('.tmp'))).toHaveLength(0);

    const rawSettings = await fs.promises.readFile(path.join(userDir, 'settings.json'), 'utf-8');
    expect(() => JSON.parse(rawSettings)).not.toThrow();

    const matches = await store.getMatches();
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe('match-concurrent');
  });

  it('reintenta rename ante EPERM/EBUSY en Windows y limpia el archivo temporal si falla definitivamente', async () => {
    const user = await store.createUser('Reintentos');
    const userDir = path.join(tempDir, 'users', user.id);
    const originalRename = fs.promises.rename.bind(fs.promises);

    let callCount = 0;
    const retrySpy = vi.spyOn(fs.promises, 'rename').mockImplementation(async (oldPath, newPath) => {
      callCount++;
      if (callCount === 1) {
        throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
      }
      if (callCount === 2) {
        throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
      }
      return originalRename(oldPath, newPath);
    });

    const updated = await store.updateSettings({ highContrast: true });
    expect(updated.highContrast).toBe(true);
    expect(retrySpy).toHaveBeenCalledTimes(3);
    expect((await fs.promises.readdir(userDir)).filter((f) => f.endsWith('.tmp'))).toHaveLength(0);

    retrySpy.mockRestore();

    const failSpy = vi
      .spyOn(fs.promises, 'rename')
      .mockRejectedValue(Object.assign(new Error('EBUSY: locked'), { code: 'EBUSY' }));

    await expect(store.updateSettings({ textSize: 'large' })).rejects.toThrow('EBUSY');
    expect(failSpy).toHaveBeenCalledTimes(5);
    expect((await fs.promises.readdir(userDir)).filter((f) => f.endsWith('.tmp'))).toHaveLength(0);

    failSpy.mockRestore();
    const persistedAfterFail = await store.getSettings();
    expect(persistedAfterFail.highContrast).toBe(true);
    expect(persistedAfterFail.textSize).toBe('normal');
  });

  it('tolera JSON corrupto o archivos ausentes devolviendo valores por defecto sin romper el arranque', async () => {
    const user = await store.createUser('Corrupto');
    const userDir = path.join(tempDir, 'users', user.id);

    await fs.promises.writeFile(path.join(userDir, 'settings.json'), '{invalid-json', 'utf-8');
    await fs.promises.writeFile(path.join(userDir, 'matches.json'), 'not-json[', 'utf-8');

    expect(await store.getSettings()).toEqual(DEFAULT_USER_SETTINGS);
    expect(await store.getMatches()).toEqual([]);

    await fs.promises.writeFile(path.join(tempDir, 'users.json'), '{corrupt', 'utf-8');
    const freshStore = new AtomicStore(tempDir);
    await freshStore.ensureInitialized();
    expect(await freshStore.getUsers()).toEqual({ version: 1, activeUserId: null, users: [] });
  });

  it('deleteUser borra la carpeta del perfil y deja activeUserId en null si era el activo', async () => {
    const user1 = await store.createUser('Uno');
    const user2 = await store.createUser('Dos');
    const user2Dir = path.join(tempDir, 'users', user2.id);

    expect(fs.existsSync(user2Dir)).toBe(true);
    expect((await store.getActiveUser())?.id).toBe(user2.id);

    const afterDelete = await store.deleteUser(user2.id);
    expect(afterDelete.activeUserId).toBeNull();
    expect(afterDelete.users.map((u) => u.id)).toEqual([user1.id]);
    expect(await store.getActiveUser()).toBeNull();
    expect(fs.existsSync(user2Dir)).toBe(false);
  });

  it('saveCheckpoint mantiene como máximo una partida in_progress, reemplaza por id y discardMatch conserva completadas', async () => {
    await store.createUser('Partidas');

    await store.saveCheckpoint(
      makeMatch({
        id: 'm-completed',
        status: 'completed',
        completedAt: '2026-12-14T08:30:00.000Z',
        post: { mood: 5, stress: 1 },
      })
    );
    await store.saveCheckpoint(makeMatch({ id: 'm-prog-1', seed: 1 }));
    await store.saveCheckpoint(makeMatch({ id: 'm-prog-1', seed: 2 }));
    const afterSecondProg = await store.saveCheckpoint(makeMatch({ id: 'm-prog-2', seed: 3 }));

    expect(afterSecondProg.map((m) => m.id)).toEqual(['m-completed', 'm-prog-2']);
    expect(afterSecondProg.filter((m) => m.status === 'in_progress')).toHaveLength(1);

    const afterDiscard = await store.discardMatch();
    expect(afterDiscard.map((m) => m.id)).toEqual(['m-completed']);
  });

  it('sin perfil activo las operaciones mutantes de ajustes y partidas fallan de forma controlada', async () => {
    await store.ensureInitialized();
    await expect(store.updateSettings({ highContrast: true })).rejects.toThrow(StoreError);
    await expect(store.saveCheckpoint(makeMatch())).rejects.toThrow(StoreError);
    await expect(store.discardMatch()).rejects.toThrow(StoreError);
  });

  it('integración createMatch -> validateMatchRecord -> AtomicStore en carpeta temporal persiste partida real', async () => {
    const user = await store.createUser('Integración');
    const startedAt = new Date().toISOString();
    let match = createMatch(20261214, { mood: 3, stress: 2 }, startedAt);

    expect(isValidId(match.id)).toBe(true);
    expect(() => validateMatchRecord(match)).not.toThrow();

    await store.saveCheckpoint(validateMatchRecord(match));

    // Jugar todas las rondas y cerrar encuentros guardando checkpoints reales
    for (const enc of match.encounters) {
      for (let r = 1; r <= enc.roundsTotal; r++) {
        match = applyRound(match, enc.index, r % 2 === 0 ? 'protect' : 'cooperate');
        await store.saveCheckpoint(validateMatchRecord(match));
      }
      match = recordGuess(match, enc.index, enc.style);
      await store.saveCheckpoint(validateMatchRecord(match));
    }

    const completed = completeMatch(
      match,
      { mood: 4, stress: 1 },
      new Date().toISOString()
    );
    await store.saveCheckpoint(validateMatchRecord(completed));

    // Reabrir almacenamiento en la misma carpeta temporal y verificar
    const reopenedStore = new AtomicStore(tempDir);
    await reopenedStore.ensureInitialized();

    const usersData = await reopenedStore.getUsers();
    const reopenedUser = usersData.users.find((u) => u.id === user.id);
    expect(reopenedUser?.matchCount).toBe(1);

    const persisted = await reopenedStore.getMatches();
    expect(persisted).toHaveLength(1);
    expect(persisted[0].id).toBe(completed.id);
    expect(persisted[0].status).toBe('completed');
    expect(persisted[0].metrics.stylesIdentified).toBe(6);
    expect(persisted[0].encounters.every((e) => e.rounds.length === e.roundsTotal)).toBe(true);
  });
});
