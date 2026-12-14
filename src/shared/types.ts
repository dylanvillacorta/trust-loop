export type ScreenId =
  | 'SPLASH'
  | 'USER_SELECT'
  | 'MENU'
  | 'GUIDE'
  | 'SETTINGS'
  | 'RECORDS'
  | 'PRE'
  | 'GAME'
  | 'POST'
  | 'FEEDBACK';

export type TextSize = 'normal' | 'large';
export type MatchStatus = 'in_progress' | 'completed';
export type GamePhase = 'intro' | 'decide' | 'result' | 'guess';
export type Choice = 'cooperate' | 'protect';
export type BlockId = 1 | 2;
export type PartnerStyle =
  | 'always_cooperate'
  | 'reciprocal'
  | 'opportunist'
  | 'grudger'
  | 'random'
  | 'switcher';
export type GuessOption = PartnerStyle | 'unsure';

export interface SelfReport {
  mood: number;               // 1..5
  stress: number;             // 1..5 (estrés o frustración)
}

export interface RoundRecord {
  round: number;              // 1..6 en Bloque 1, 1..5 en Bloque 2
  studentChoice: Choice;
  partnerChoice: Choice;
  studentPoints: number;      // 0 | 1 | 3 | 5
  partnerPoints: number;      // 0 | 1 | 3 | 5
  betrayal: boolean;          // estudiante coopera y compañero se protege
}

export interface EncounterRecord {
  index: number;              // 1..6 en el orden de la partida
  block: BlockId;
  roundsTotal: number;        // 6 en Bloque 1, 5 en Bloque 2
  partnerId: string;          // id de src/shared/partners.ts
  style: PartnerStyle;
  randomPlan: Choice[] | null; // solo para 'random'
  guess: GuessOption | null;  // null hasta cerrar el encuentro
  rounds: RoundRecord[];
}

export interface MatchMetrics {
  individualScore: number;
  groupScore: number;
  groupScoreMax: number;      // 6 × rondas jugadas
  cooperationRate: number;    // 0..1 sobre rondas jugadas
  trustWithCooperators: number | null; // 0..1 con always_cooperate y reciprocal
  betrayalsReceived: number;
  betrayalResponses: { cooperated: number; protected: number };
  stylesIdentified: number;   // 0..6, solo encuentros cerrados
}

export interface MatchRecord {
  id: string;
  startedAt: string;
  completedAt: string | null;
  status: MatchStatus;
  seed: number;
  pre: SelfReport;
  post: SelfReport | null;
  encounters: EncounterRecord[]; // siempre 6, creados al iniciar la partida
  metrics: MatchMetrics;         // recalculadas en cada checkpoint
}

export interface UserProfile {
  id: string;
  name: string;
  createdAt: string;
  lastActiveAt: string;
  matchCount?: number;
}

export interface UsersData {
  version: 1;
  activeUserId: string | null;
  users: UserProfile[];
}

export interface UserSettings {
  version: 1;
  highContrast: boolean;
  textSize: TextSize;
  reduceMotion: boolean;
  audioEnabled: boolean;
  audioVolume: number;
  hasSeenGuide: boolean;
}

export interface TrustLoopApi {
  getUsers(): Promise<UsersData>;
  getActiveUser(): Promise<UserProfile | null>;
  selectUser(userId: string): Promise<UserProfile>;
  createUser(name: string): Promise<UserProfile>;
  deleteUser(userId: string): Promise<UsersData>;
  getSettings(): Promise<UserSettings>;
  updateSettings(patch: Partial<UserSettings>): Promise<UserSettings>;
  getMatches(): Promise<MatchRecord[]>;
  saveCheckpoint(match: MatchRecord): Promise<MatchRecord[]>;
  discardMatch(): Promise<MatchRecord[]>;
  getStoragePath(): Promise<string>;
}

declare global {
  interface Window {
    trustLoopApi: TrustLoopApi;
  }
}
