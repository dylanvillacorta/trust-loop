import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { isSameProfileName, validateProfileName } from '../../src/logic/profileName';
import type {
  MatchRecord,
  UserProfile,
  UsersData,
  UserSettings,
} from '../../src/shared/types';
import { isValidUserId, validateMatchRecord } from '../ipcValidation';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  version: 1,
  highContrast: false,
  textSize: 'normal',
  reduceMotion: false,
  audioEnabled: true,
  audioVolume: 0.7,
  hasSeenGuide: false,
};

const RENAME_RETRYABLE_CODES = new Set(['EPERM', 'EBUSY']);
const RENAME_MAX_ATTEMPTS = 5;
const RENAME_RETRY_DELAY_MS = 25;

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreError';
  }
}

export function createDefaultUsersData(): UsersData {
  return {
    version: 1,
    activeUserId: null,
    users: [],
  };
}

/**
 * Resuelve la carpeta canónica de persistencia de TrustLoop (%LOCALAPPDATA%/TrustLoop en Windows).
 * `TRUSTLOOP_DATA_DIR` permite redirigir la carpeta de datos desde tests o scripts de capturas.
 */
export function resolveCanonicalStoragePath(): string {
  const envOverride = process.env.TRUSTLOOP_DATA_DIR?.trim();
  if (envOverride) {
    return path.resolve(envOverride);
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const electron = require('electron');
    const app = electron?.app || electron?.remote?.app;
    if (app && typeof app.getPath === 'function') {
      const appDataDir = app.getPath('appData');
      if (process.platform === 'win32') {
        return path.join(appDataDir, '..', 'Local', 'TrustLoop');
      }
      return path.join(appDataDir, 'TrustLoop');
    }
  } catch {
    // Entorno Node/Vitest sin app de Electron
  }

  if (process.platform === 'win32') {
    const localAppData =
      process.env.LOCALAPPDATA ||
      (process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'AppData', 'Local') : '');
    if (localAppData) {
      return path.join(localAppData, 'TrustLoop');
    }
  }

  const home = process.env.HOME || process.env.USERPROFILE || '.';
  return path.join(home, '.trustloop');
}

function sanitizeSettings(raw: unknown): UserSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_USER_SETTINGS };
  }

  const parsed = raw as Record<string, unknown>;
  const audioVolume =
    typeof parsed.audioVolume === 'number' && Number.isFinite(parsed.audioVolume)
      ? Math.min(1, Math.max(0, parsed.audioVolume))
      : DEFAULT_USER_SETTINGS.audioVolume;

  return {
    version: 1,
    highContrast:
      typeof parsed.highContrast === 'boolean'
        ? parsed.highContrast
        : DEFAULT_USER_SETTINGS.highContrast,
    textSize:
      parsed.textSize === 'normal' || parsed.textSize === 'large'
        ? parsed.textSize
        : DEFAULT_USER_SETTINGS.textSize,
    reduceMotion:
      typeof parsed.reduceMotion === 'boolean'
        ? parsed.reduceMotion
        : DEFAULT_USER_SETTINGS.reduceMotion,
    audioEnabled:
      typeof parsed.audioEnabled === 'boolean'
        ? parsed.audioEnabled
        : DEFAULT_USER_SETTINGS.audioEnabled,
    audioVolume,
    hasSeenGuide:
      typeof parsed.hasSeenGuide === 'boolean'
        ? parsed.hasSeenGuide
        : DEFAULT_USER_SETTINGS.hasSeenGuide,
  };
}

function tryValidateMatch(item: unknown): MatchRecord | null {
  try {
    return validateMatchRecord(item);
  } catch {
    return null;
  }
}

function serializeUsersData(usersData: UsersData): UsersData {
  return {
    version: 1,
    activeUserId: usersData.activeUserId,
    users: usersData.users.map((u) => ({
      id: u.id,
      name: u.name,
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt,
    })),
  };
}

export class AtomicStore {
  private readonly customBaseDir?: string;
  private readonly writeQueues = new Map<string, Promise<unknown>>();
  private activeUserId: string | null = null;

  constructor(customBaseDir?: string) {
    this.customBaseDir = customBaseDir ? path.resolve(customBaseDir) : undefined;
  }

  public getBaseDir(): string {
    return this.customBaseDir ?? resolveCanonicalStoragePath();
  }

  public getActiveUserId(): string | null {
    return this.activeUserId;
  }

  private resolveUserDir(userId: string): string {
    if (!isValidUserId(userId)) {
      throw new StoreError('El identificador de perfil no es válido.');
    }
    const usersRoot = path.resolve(this.getBaseDir(), 'users');
    const userDir = path.resolve(usersRoot, userId);
    if (path.dirname(userDir) !== usersRoot || !userDir.startsWith(usersRoot + path.sep)) {
      throw new StoreError('El identificador de perfil no es válido.');
    }
    return userDir;
  }

  private getUserFileRelPath(userId: string, filename: 'settings.json' | 'matches.json'): string {
    this.resolveUserDir(userId);
    return path.join('users', userId, filename);
  }

  private async runWithLock<T>(fileKey: string, action: () => Promise<T>): Promise<T> {
    const previousQueue = this.writeQueues.get(fileKey) || Promise.resolve();

    let resolveTask!: (value: T) => void;
    let rejectTask!: (reason?: unknown) => void;

    const taskPromise = new Promise<T>((resolve, reject) => {
      resolveTask = resolve;
      rejectTask = reject;
    });

    const nextQueue = previousQueue
      .catch(() => {})
      .then(async () => {
        try {
          const result = await action();
          resolveTask(result);
        } catch (error) {
          rejectTask(error);
        }
      });

    this.writeQueues.set(fileKey, nextQueue);
    return taskPromise;
  }

  private async writeAtomic(relPath: string, content: string): Promise<void> {
    const targetPath = path.join(this.getBaseDir(), relPath);
    const dirPath = path.dirname(targetPath);
    await fs.promises.mkdir(dirPath, { recursive: true });

    const basename = path.basename(relPath);
    const tempFilename = `${basename}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
    const tempPath = path.join(dirPath, tempFilename);

    try {
      await fs.promises.writeFile(tempPath, content, 'utf-8');

      for (let attempt = 1; attempt <= RENAME_MAX_ATTEMPTS; attempt++) {
        try {
          await fs.promises.rename(tempPath, targetPath);
          break;
        } catch (renameError) {
          const code = (renameError as NodeJS.ErrnoException)?.code;
          const isRetryable = typeof code === 'string' && RENAME_RETRYABLE_CODES.has(code);
          if (!isRetryable || attempt === RENAME_MAX_ATTEMPTS) {
            throw renameError;
          }
          await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_DELAY_MS * attempt));
        }
      }
    } catch (error) {
      try {
        await fs.promises.unlink(tempPath);
      } catch {
        // Ignorar si el archivo temporal ya no existe
      }
      throw error;
    }
  }

  private async ensureUserFiles(userId: string): Promise<void> {
    const settingsRelPath = this.getUserFileRelPath(userId, 'settings.json');
    const matchesRelPath = this.getUserFileRelPath(userId, 'matches.json');
    const baseDir = this.getBaseDir();
    const settingsFull = path.join(baseDir, settingsRelPath);
    const matchesFull = path.join(baseDir, matchesRelPath);

    if (!fs.existsSync(settingsFull)) {
      await this.writeAtomic(settingsRelPath, JSON.stringify(DEFAULT_USER_SETTINGS, null, 2));
    }
    if (!fs.existsSync(matchesFull)) {
      await this.writeAtomic(matchesRelPath, JSON.stringify([], null, 2));
    }
  }

  private async resolveActiveUserId(): Promise<string | null> {
    if (this.activeUserId && isValidUserId(this.activeUserId)) {
      return this.activeUserId;
    }
    const usersData = await this.getUsers();
    this.activeUserId = usersData.activeUserId;
    return this.activeUserId;
  }

  private async readSettingsForUser(userId: string): Promise<UserSettings> {
    const relPath = this.getUserFileRelPath(userId, 'settings.json');
    const settingsPath = path.join(this.getBaseDir(), relPath);

    try {
      const raw = await fs.promises.readFile(settingsPath, 'utf-8');
      const parsed = JSON.parse(raw);
      return sanitizeSettings(parsed);
    } catch {
      return { ...DEFAULT_USER_SETTINGS };
    }
  }

  private async readMatchesForUser(userId: string): Promise<MatchRecord[]> {
    const relPath = this.getUserFileRelPath(userId, 'matches.json');
    const matchesPath = path.join(this.getBaseDir(), relPath);

    try {
      const raw = await fs.promises.readFile(matchesPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      const validMatches: MatchRecord[] = [];
      for (const item of parsed) {
        const validated = tryValidateMatch(item);
        if (validated) {
          validMatches.push(validated);
        }
      }
      return validMatches;
    } catch {
      return [];
    }
  }

  public async ensureInitialized(): Promise<void> {
    const baseDir = this.getBaseDir();
    await fs.promises.mkdir(baseDir, { recursive: true });

    const usersPath = path.join(baseDir, 'users.json');
    let shouldWriteUsers = false;

    try {
      const stat = await fs.promises.stat(usersPath);
      if (stat.size === 0) {
        shouldWriteUsers = true;
      } else {
        const raw = await fs.promises.readFile(usersPath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) {
          shouldWriteUsers = true;
        } else if (typeof parsed.activeUserId === 'string' && isValidUserId(parsed.activeUserId)) {
          const exists = parsed.users.some(
            (u: unknown) =>
              u &&
              typeof u === 'object' &&
              isValidUserId((u as UserProfile).id) &&
              (u as UserProfile).id === parsed.activeUserId
          );
          this.activeUserId = exists ? parsed.activeUserId : null;
        }
      }
    } catch {
      shouldWriteUsers = true;
    }

    if (shouldWriteUsers) {
      await this.writeAtomic('users.json', JSON.stringify(createDefaultUsersData(), null, 2));
    }
  }

  public async getUsers(): Promise<UsersData> {
    const usersPath = path.join(this.getBaseDir(), 'users.json');
    try {
      const raw = await fs.promises.readFile(usersPath, 'utf-8');
      const parsed = JSON.parse(raw);

      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.users)) {
        const validatedUsers: UserProfile[] = parsed.users
          .filter(
            (u: unknown): u is UserProfile =>
              Boolean(u) &&
              typeof u === 'object' &&
              isValidUserId((u as UserProfile).id) &&
              typeof (u as UserProfile).name === 'string' &&
              (u as UserProfile).name.length > 0
          )
          .map((u: UserProfile) => ({
            id: u.id,
            name: u.name,
            createdAt: typeof u.createdAt === 'string' ? u.createdAt : new Date().toISOString(),
            lastActiveAt:
              typeof u.lastActiveAt === 'string' ? u.lastActiveAt : new Date().toISOString(),
          }));

        const candidateActiveId =
          this.activeUserId ??
          (typeof parsed.activeUserId === 'string' ? parsed.activeUserId : null);

        const activeExists =
          candidateActiveId !== null &&
          isValidUserId(candidateActiveId) &&
          validatedUsers.some((u) => u.id === candidateActiveId);

        const resolvedActiveId = activeExists ? candidateActiveId : null;
        if (!activeExists && this.activeUserId !== null) {
          this.activeUserId = null;
        }

        const enrichedUsers: UserProfile[] = await Promise.all(
          validatedUsers.map(async (u) => ({
            ...u,
            matchCount: (await this.readMatchesForUser(u.id)).length,
          }))
        );

        return {
          version: 1,
          activeUserId: resolvedActiveId,
          users: enrichedUsers,
        };
      }
    } catch {
      // Archivo ausente o corrupto: devolver valores por defecto
    }

    this.activeUserId = null;
    return createDefaultUsersData();
  }

  public async getActiveUser(): Promise<UserProfile | null> {
    const usersData = await this.getUsers();
    if (!usersData.activeUserId) {
      return null;
    }
    this.activeUserId = usersData.activeUserId;
    return usersData.users.find((u) => u.id === usersData.activeUserId) ?? null;
  }

  public async selectUser(userId: string): Promise<UserProfile> {
    if (!isValidUserId(userId)) {
      throw new StoreError('El identificador de perfil no es válido.');
    }

    return this.runWithLock('users.json', async () => {
      const usersData = await this.getUsers();
      const user = usersData.users.find((u) => u.id === userId);
      if (!user) {
        throw new StoreError('Perfil no encontrado.');
      }

      user.lastActiveAt = new Date().toISOString();
      this.activeUserId = user.id;
      usersData.activeUserId = user.id;

      await this.writeAtomic('users.json', JSON.stringify(serializeUsersData(usersData), null, 2));
      await this.ensureUserFiles(user.id);
      const matchCount = (await this.readMatchesForUser(user.id)).length;

      return { ...user, matchCount };
    });
  }

  public async createUser(name: string): Promise<UserProfile> {
    const validation = validateProfileName(name);
    if (!validation.valid) {
      throw new StoreError(validation.error ?? 'El nombre del perfil no es válido.');
    }

    return this.runWithLock('users.json', async () => {
      const usersData = await this.getUsers();
      const existing = usersData.users.find((u) => isSameProfileName(u.name, validation.normalized));

      if (existing) {
        existing.lastActiveAt = new Date().toISOString();
        this.activeUserId = existing.id;
        usersData.activeUserId = existing.id;

        await this.writeAtomic('users.json', JSON.stringify(serializeUsersData(usersData), null, 2));
        await this.ensureUserFiles(existing.id);
        const matchCount = (await this.readMatchesForUser(existing.id)).length;

        return { ...existing, matchCount };
      }

      const now = new Date().toISOString();
      let id = crypto.randomUUID();
      while (usersData.users.some((u) => u.id === id)) {
        id = crypto.randomUUID();
      }

      const newUser: UserProfile = {
        id,
        name: validation.normalized,
        createdAt: now,
        lastActiveAt: now,
      };

      await this.writeAtomic(
        this.getUserFileRelPath(id, 'settings.json'),
        JSON.stringify(DEFAULT_USER_SETTINGS, null, 2)
      );
      await this.writeAtomic(
        this.getUserFileRelPath(id, 'matches.json'),
        JSON.stringify([], null, 2)
      );

      usersData.users.push(newUser);
      this.activeUserId = newUser.id;
      usersData.activeUserId = newUser.id;

      await this.writeAtomic('users.json', JSON.stringify(serializeUsersData(usersData), null, 2));

      return { ...newUser, matchCount: 0 };
    });
  }

  public async deleteUser(userId: string): Promise<UsersData> {
    if (!isValidUserId(userId)) {
      throw new StoreError('El identificador de perfil no es válido.');
    }

    return this.runWithLock('users.json', async () => {
      const usersData = await this.getUsers();
      const index = usersData.users.findIndex((u) => u.id === userId);
      if (index === -1) {
        return usersData;
      }

      usersData.users.splice(index, 1);
      if (this.activeUserId === userId) {
        this.activeUserId = null;
      }
      if (usersData.activeUserId === userId) {
        usersData.activeUserId = null;
      }

      await this.writeAtomic('users.json', JSON.stringify(serializeUsersData(usersData), null, 2));

      // Eliminar archivos aislados del usuario (confinado a baseDir/users)
      const userDir = this.resolveUserDir(userId);
      await fs.promises.rm(userDir, { recursive: true, force: true });

      return usersData;
    });
  }

  public async getSettings(): Promise<UserSettings> {
    const userId = await this.resolveActiveUserId();
    if (!userId) {
      return { ...DEFAULT_USER_SETTINGS };
    }
    return this.readSettingsForUser(userId);
  }

  public async updateSettings(patch: Partial<UserSettings>): Promise<UserSettings> {
    const userId = await this.resolveActiveUserId();
    if (!userId) {
      throw new StoreError('No hay un perfil activo seleccionado.');
    }

    const relPath = this.getUserFileRelPath(userId, 'settings.json');
    return this.runWithLock(relPath, async () => {
      const current = await this.readSettingsForUser(userId);

      const updated: UserSettings = {
        version: 1,
        highContrast:
          typeof patch.highContrast === 'boolean' ? patch.highContrast : current.highContrast,
        textSize:
          patch.textSize === 'normal' || patch.textSize === 'large'
            ? patch.textSize
            : current.textSize,
        reduceMotion:
          typeof patch.reduceMotion === 'boolean' ? patch.reduceMotion : current.reduceMotion,
        audioEnabled:
          typeof patch.audioEnabled === 'boolean' ? patch.audioEnabled : current.audioEnabled,
        audioVolume:
          typeof patch.audioVolume === 'number' && Number.isFinite(patch.audioVolume)
            ? Math.min(1, Math.max(0, patch.audioVolume))
            : current.audioVolume,
        hasSeenGuide:
          typeof patch.hasSeenGuide === 'boolean' ? patch.hasSeenGuide : current.hasSeenGuide,
      };

      await this.writeAtomic(relPath, JSON.stringify(updated, null, 2));
      return updated;
    });
  }

  public async getMatches(): Promise<MatchRecord[]> {
    const userId = await this.resolveActiveUserId();
    if (!userId) {
      return [];
    }
    return this.readMatchesForUser(userId);
  }

  public async saveCheckpoint(match: MatchRecord): Promise<MatchRecord[]> {
    const userId = await this.resolveActiveUserId();
    if (!userId) {
      throw new StoreError('No hay un perfil activo seleccionado.');
    }

    const relPath = this.getUserFileRelPath(userId, 'matches.json');
    return this.runWithLock(relPath, async () => {
      const existingMatches = await this.readMatchesForUser(userId);

      // Como máximo una partida in_progress por perfil; conserva las completadas.
      const baseMatches =
        match.status === 'in_progress'
          ? existingMatches.filter((m) => m.id === match.id || m.status !== 'in_progress')
          : existingMatches;

      const index = baseMatches.findIndex((m) => m.id === match.id);
      if (index !== -1) {
        baseMatches[index] = match;
      } else {
        baseMatches.push(match);
      }

      await this.writeAtomic(relPath, JSON.stringify(baseMatches, null, 2));
      return baseMatches;
    });
  }

  public async discardMatch(): Promise<MatchRecord[]> {
    const userId = await this.resolveActiveUserId();
    if (!userId) {
      throw new StoreError('No hay un perfil activo seleccionado.');
    }

    const relPath = this.getUserFileRelPath(userId, 'matches.json');
    return this.runWithLock(relPath, async () => {
      const matches = await this.readMatchesForUser(userId);
      const filtered = matches.filter((m) => m.status !== 'in_progress');
      await this.writeAtomic(relPath, JSON.stringify(filtered, null, 2));
      return filtered;
    });
  }
}

export const atomicStore = new AtomicStore();
