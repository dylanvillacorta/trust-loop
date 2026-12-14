import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  completeMatch,
  createMatch,
  getResumeState,
  getStartDestination,
  isSameProfileName,
  validateProfileName,
  type ResumeState,
} from '../../logic/index';
import type {
  MatchRecord,
  ScreenId,
  SelfReport,
  TrustLoopApi,
  UserProfile,
  UserSettings,
  UsersData,
} from '../../shared/types';

export const SPLASH_DURATION_MS = 2500;

export const DEFAULT_SETTINGS: UserSettings = {
  version: 1,
  highContrast: false,
  textSize: 'normal',
  reduceMotion: false,
  audioEnabled: true,
  audioVolume: 0.7,
  hasSeenGuide: false,
};

export const DEFAULT_USERS_DATA: UsersData = {
  version: 1,
  activeUserId: null,
  users: [],
};

export type GuideOrigin = 'MENU' | 'SETTINGS';

function getApi(): TrustLoopApi | undefined {
  return typeof window !== 'undefined' ? window.trustLoopApi : undefined;
}

function invokeSafe<T>(fn: (() => Promise<T>) | undefined): Promise<T> {
  if (typeof fn !== 'function') {
    return Promise.reject(new Error('API IPC no disponible.'));
  }
  try {
    return Promise.resolve(fn());
  } catch (err) {
    return Promise.reject(err);
  }
}

function generateSeed(): number {
  const fixedSeed = (window as { __trustLoopFixedSeed?: unknown }).__trustLoopFixedSeed;
  if (typeof fixedSeed === 'number' && Number.isFinite(fixedSeed)) {
    return fixedSeed >>> 0;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0];
  }
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

export interface UseAppStateOptions {
  splashDurationMs?: number;
  initialScreen?: ScreenId;
}

export interface ProfileSubmitResult {
  ok: boolean;
  error?: string;
}

export interface AppState {
  screen: ScreenId;
  usersData: UsersData;
  activeUser: UserProfile | null;
  settings: UserSettings;
  matches: MatchRecord[];
  currentMatch: MatchRecord | null;
  feedbackMatch: MatchRecord | null;
  resumeState: ResumeState | null;
  guideOrigin: GuideOrigin;
  errorMessage: string | null;
  clearError: () => void;
  navigateTo: (screen: ScreenId) => void;
  selectProfile: (userId: string) => Promise<void>;
  createOrEnterProfile: (rawName: string) => Promise<ProfileSubmitResult>;
  deleteProfile: (userId: string) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  openGuide: (origin: GuideOrigin) => void;
  finishGuide: () => Promise<void>;
  backFromGuide: () => void;
  startFromMenu: () => void;
  discardMatchAndStart: () => Promise<void>;
  continueFromMenu: () => void;
  submitPre: (pre: SelfReport) => Promise<void>;
  saveGameCheckpoint: (updatedMatch: MatchRecord) => Promise<void>;
  submitPost: (post: SelfReport) => Promise<void>;
  openFeedback: (match: MatchRecord) => void;
}

export function useAppState(options: UseAppStateOptions = {}): AppState {
  const splashDurationMs = options.splashDurationMs ?? SPLASH_DURATION_MS;
  const [screen, setScreen] = useState<ScreenId>(options.initialScreen ?? 'SPLASH');
  const [usersData, setUsersData] = useState<UsersData>(DEFAULT_USERS_DATA);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [currentMatch, setCurrentMatch] = useState<MatchRecord | null>(null);
  const [feedbackMatch, setFeedbackMatch] = useState<MatchRecord | null>(null);
  const [guideOrigin, setGuideOrigin] = useState<GuideOrigin>('MENU');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  // Aplicar ajustes de accesibilidad inmediatamente en el nodo raíz
  useEffect(() => {
    const root = document.documentElement;
    if (settings.highContrast) {
      root.setAttribute('data-contrast', 'high');
    } else {
      root.removeAttribute('data-contrast');
    }
    root.setAttribute('data-text-size', settings.textSize);
    root.setAttribute('data-reduce-motion', settings.reduceMotion ? 'true' : 'false');
  }, [settings.highContrast, settings.textSize, settings.reduceMotion]);

  // Precarga inicial en paralelo y transición SPLASH -> USER_SELECT sin bloquear
  useEffect(() => {
    let cancelled = false;
    const api = getApi();

    const preload = async () => {
      if (!api) {
        return;
      }
      const [usersRes, activeRes, settingsRes, matchesRes] = await Promise.allSettled([
        invokeSafe(() => api.getUsers()),
        invokeSafe(() => api.getActiveUser()),
        invokeSafe(() => api.getSettings()),
        invokeSafe(() => api.getMatches()),
      ]);

      if (cancelled) {
        return;
      }

      if (usersRes.status === 'fulfilled') {
        setUsersData(usersRes.value);
      }
      if (activeRes.status === 'fulfilled') {
        setActiveUser(activeRes.value);
      }
      if (settingsRes.status === 'fulfilled') {
        setSettings(settingsRes.value);
      }
      if (matchesRes.status === 'fulfilled') {
        setMatches(matchesRes.value);
        const activeMatch = matchesRes.value.find((m) => m.status === 'in_progress') ?? null;
        setCurrentMatch(activeMatch);
      }
    };

    void preload();

    if (options.initialScreen && options.initialScreen !== 'SPLASH') {
      return () => {
        cancelled = true;
      };
    }

    const timer = window.setTimeout(() => {
      if (!cancelled) {
        setScreen((prev) => (prev === 'SPLASH' ? 'USER_SELECT' : prev));
      }
    }, splashDurationMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [splashDurationMs, options.initialScreen]);

  const resumeState = useMemo(() => getResumeState(matches), [matches]);

  const navigateTo = useCallback((nextScreen: ScreenId) => {
    setErrorMessage(null);
    setScreen(nextScreen);
  }, []);

  const loadActiveProfileState = useCallback(async (user: UserProfile) => {
    const api = getApi();
    setActiveUser(user);
    if (!api) {
      setSettings(DEFAULT_SETTINGS);
      setMatches([]);
      setCurrentMatch(null);
      return;
    }

    const [usersRes, settingsRes, matchesRes] = await Promise.allSettled([
      invokeSafe(() => api.getUsers()),
      invokeSafe(() => api.getSettings()),
      invokeSafe(() => api.getMatches()),
    ]);

    if (usersRes.status === 'fulfilled') {
      setUsersData(usersRes.value);
    }
    if (settingsRes.status === 'fulfilled') {
      setSettings(settingsRes.value);
    } else {
      setSettings(DEFAULT_SETTINGS);
    }
    if (matchesRes.status === 'fulfilled') {
      setMatches(matchesRes.value);
      const activeMatch = matchesRes.value.find((m) => m.status === 'in_progress') ?? null;
      setCurrentMatch(activeMatch);
    } else {
      setMatches([]);
      setCurrentMatch(null);
    }
  }, []);

  const selectProfile = useCallback(
    async (userId: string) => {
      const api = getApi();
      setErrorMessage(null);
      try {
        if (!api) {
          const fallback = usersData.users.find((u) => u.id === userId) ?? null;
          if (fallback) {
            setActiveUser(fallback);
            setScreen('MENU');
          }
          return;
        }
        const selected = await api.selectUser(userId);
        await loadActiveProfileState(selected);
        setScreen('MENU');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'No se pudo seleccionar el perfil.',
        );
      }
    },
    [loadActiveProfileState, usersData.users],
  );

  const createOrEnterProfile = useCallback(
    async (rawName: string): Promise<ProfileSubmitResult> => {
      const validation = validateProfileName(rawName);
      if (!validation.valid) {
        return { ok: false, error: validation.error };
      }

      const existing = usersData.users.find((u) =>
        isSameProfileName(u.name, validation.normalized),
      );
      if (existing) {
        await selectProfile(existing.id);
        return { ok: true };
      }

      const api = getApi();
      setErrorMessage(null);
      try {
        if (!api) {
          return { ok: false, error: 'Servicio de perfiles no disponible.' };
        }
        const created = await api.createUser(validation.normalized);
        await loadActiveProfileState(created);
        setScreen('MENU');
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'No se pudo crear el perfil.';
        return { ok: false, error: message };
      }
    },
    [loadActiveProfileState, selectProfile, usersData.users],
  );

  const deleteProfile = useCallback(
    async (userId: string) => {
      const api = getApi();
      setErrorMessage(null);
      try {
        if (!api) {
          return;
        }
        const updated = await api.deleteUser(userId);
        setUsersData(updated);
        if (activeUser?.id === userId || updated.activeUserId === null) {
          setActiveUser(null);
          setSettings(DEFAULT_SETTINGS);
          setMatches([]);
          setCurrentMatch(null);
          setFeedbackMatch(null);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'No se pudo eliminar el perfil.',
        );
      }
    },
    [activeUser?.id],
  );

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    const api = getApi();
    if (!api) {
      return;
    }
    try {
      const persisted = await api.updateSettings(patch);
      setSettings(persisted);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudieron guardar los ajustes.',
      );
    }
  }, []);

  const openGuide = useCallback((origin: GuideOrigin) => {
    setGuideOrigin(origin);
    setScreen('GUIDE');
  }, []);

  const finishGuide = useCallback(async () => {
    if (!settings.hasSeenGuide) {
      await updateSettings({ hasSeenGuide: true });
    }
    if (guideOrigin === 'SETTINGS') {
      setScreen('SETTINGS');
    } else {
      setScreen('PRE');
    }
  }, [guideOrigin, settings.hasSeenGuide, updateSettings]);

  const backFromGuide = useCallback(() => {
    if (guideOrigin === 'SETTINGS') {
      setScreen('SETTINGS');
    } else {
      setScreen('MENU');
    }
  }, [guideOrigin]);

  const startFromMenu = useCallback(() => {
    const dest = getStartDestination(settings);
    if (dest === 'GUIDE') {
      setGuideOrigin('MENU');
    }
    setScreen(dest);
  }, [settings]);

  const discardMatchAndStart = useCallback(async () => {
    const api = getApi();
    setErrorMessage(null);
    try {
      if (api) {
        const updatedMatches = await api.discardMatch();
        setMatches(updatedMatches);
      } else {
        setMatches((prev) => prev.filter((m) => m.status !== 'in_progress'));
      }
      setCurrentMatch(null);
      const dest = getStartDestination(settings);
      if (dest === 'GUIDE') {
        setGuideOrigin('MENU');
      }
      setScreen(dest);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo descartar la partida.',
      );
    }
  }, [settings]);

  const continueFromMenu = useCallback(() => {
    if (!resumeState) {
      return;
    }
    setCurrentMatch(resumeState.match);
    setScreen(resumeState.destination);
  }, [resumeState]);

  const submitPre = useCallback(async (pre: SelfReport) => {
    const now = new Date().toISOString();
    const seed = generateSeed();
    const isCaptureMode =
      typeof (window as { __trustLoopFixedSeed?: unknown }).__trustLoopFixedSeed === 'number';
    const captureMatchId = isCaptureMode ? `match-${seed}-${Date.now()}` : undefined;
    const match = createMatch(seed, pre, now, captureMatchId);
    const api = getApi();
    setErrorMessage(null);
    try {
      if (api) {
        const updatedMatches = await api.saveCheckpoint(match);
        setMatches(updatedMatches);
      } else {
        setMatches((prev) => [match, ...prev]);
      }
      setCurrentMatch(match);
      setScreen('GAME');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo iniciar la partida.',
      );
    }
  }, []);

  const saveGameCheckpoint = useCallback(async (updatedMatch: MatchRecord) => {
    setCurrentMatch(updatedMatch);
    setMatches((prev) => {
      const exists = prev.some((m) => m.id === updatedMatch.id);
      return exists
        ? prev.map((m) => (m.id === updatedMatch.id ? updatedMatch : m))
        : [updatedMatch, ...prev];
    });
    const api = getApi();
    if (!api) {
      return;
    }
    const updatedMatches = await api.saveCheckpoint(updatedMatch);
    setMatches(updatedMatches);
  }, []);

  const submitPost = useCallback(
    async (post: SelfReport) => {
      if (!currentMatch) {
        setScreen('MENU');
        return;
      }
      const completed = completeMatch(
        currentMatch,
        post,
        new Date().toISOString(),
      );
      const api = getApi();
      setErrorMessage(null);
      try {
        if (api) {
          const updatedMatches = await api.saveCheckpoint(completed);
          setMatches(updatedMatches);
        } else {
          setMatches((prev) =>
            prev.map((m) => (m.id === completed.id ? completed : m)),
          );
        }
        setCurrentMatch(null);
        setFeedbackMatch(completed);
        setScreen('FEEDBACK');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'No se pudo guardar el cierre.',
        );
      }
    },
    [currentMatch],
  );

  const openFeedback = useCallback((match: MatchRecord) => {
    setFeedbackMatch(match);
    setScreen('FEEDBACK');
  }, []);

  return {
    screen,
    usersData,
    activeUser,
    settings,
    matches,
    currentMatch,
    feedbackMatch,
    resumeState,
    guideOrigin,
    errorMessage,
    clearError,
    navigateTo,
    selectProfile,
    createOrEnterProfile,
    deleteProfile,
    updateSettings,
    openGuide,
    finishGuide,
    backFromGuide,
    startFromMenu,
    discardMatchAndStart,
    continueFromMenu,
    submitPre,
    saveGameCheckpoint,
    submitPost,
    openFeedback,
  };
}
