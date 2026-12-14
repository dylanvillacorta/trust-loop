import * as crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import {
  IpcValidationError,
  USER_ID_PATTERN,
  validateMatchRecord,
  validateSettingsPatch,
  validateUserId,
  validateUserName,
} from '../../electron/ipcValidation';
import type { EncounterRecord, MatchRecord } from '../../src/shared/types';

function makeValidEncounters(): EncounterRecord[] {
  return [
    {
      index: 1,
      block: 1,
      roundsTotal: 6,
      partnerId: 'alba',
      style: 'always_cooperate',
      randomPlan: null,
      guess: 'always_cooperate',
      rounds: [
        {
          round: 1,
          studentChoice: 'cooperate',
          partnerChoice: 'cooperate',
          studentPoints: 3,
          partnerPoints: 3,
          betrayal: false,
        },
        {
          round: 2,
          studentChoice: 'cooperate',
          partnerChoice: 'protect',
          studentPoints: 0,
          partnerPoints: 5,
          betrayal: true,
        },
      ],
    },
    {
      index: 2,
      block: 1,
      roundsTotal: 6,
      partnerId: 'bruno',
      style: 'reciprocal',
      randomPlan: null,
      guess: 'unsure',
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
}

function makeValidMatch(overrides: Partial<MatchRecord> = {}): MatchRecord {
  return {
    id: 'match-abc-1',
    startedAt: '2026-12-14T08:00:00.000Z',
    completedAt: null,
    status: 'in_progress',
    seed: 42,
    pre: { mood: 3, stress: 2 },
    post: null,
    encounters: makeValidEncounters(),
    metrics: {
      individualScore: 3,
      groupScore: 11,
      groupScoreMax: 12,
      cooperationRate: 1,
      trustWithCooperators: 1,
      betrayalsReceived: 1,
      betrayalResponses: { cooperated: 0, protected: 0 },
      stylesIdentified: 1,
    },
    ...overrides,
  };
}

describe('Validación IPC: userId UUID, traversal y createUser', () => {
  it('acepta UUID generado por crypto.randomUUID()', () => {
    const validId = crypto.randomUUID();
    expect(USER_ID_PATTERN.test(validId)).toBe(true);
    expect(validateUserId(validId)).toBe(validId);
  });

  it.each([
    ['vacío', ''],
    ['no cadena', 42],
    ['punto actual', '.'],
    ['doble punto', '..'],
    ['traversal POSIX', '../users/otro'],
    ['traversal Windows', '..\\users\\otro'],
    ['traversal con UUID', `${crypto.randomUUID()}/../../evil`],
    ['ruta absoluta POSIX', '/etc/passwd'],
    ['ruta absoluta Windows', 'C:\\Windows\\System32'],
    ['byte nulo', `${crypto.randomUUID()}\0`],
    ['espacios', `${crypto.randomUUID()} `],
    ['formato no UUID', 'user-1700000000000-a1b2c3'],
    ['nombre reservado Windows', 'CON'],
  ])('rechaza userId inválido o traversal (%s)', (_label, badId) => {
    expect(() => validateUserId(badId)).toThrow(IpcValidationError);
  });

  it('valida y normaliza nombres de perfil según §6', () => {
    expect(validateUserName('  Ana Sofía-01.  ')).toBe('Ana Sofía-01.');
    for (const invalid of ['', '   ', 'a'.repeat(33), 'Ana@123', 123]) {
      expect(() => validateUserName(invalid)).toThrow(IpcValidationError);
    }
  });
});

describe('Validación IPC: updateSettings', () => {
  it('acepta ajustes parciales válidos dentro de rango', () => {
    expect(
      validateSettingsPatch({
        version: 1,
        highContrast: true,
        textSize: 'large',
        reduceMotion: false,
        audioEnabled: true,
        audioVolume: 0,
        hasSeenGuide: false,
      })
    ).toEqual({
      version: 1,
      highContrast: true,
      textSize: 'large',
      reduceMotion: false,
      audioEnabled: true,
      audioVolume: 0,
      hasSeenGuide: false,
    });
  });

  it.each([
    ['null', null],
    ['array', []],
    ['clave desconocida', { extraEvilKey: true }],
    ['version distinta de 1', { version: 2 }],
    ['audioVolume negativo', { audioVolume: -0.01 }],
    ['audioVolume > 1', { audioVolume: 1.01 }],
    ['audioVolume NaN', { audioVolume: Number.NaN }],
    ['textSize inválido', { textSize: 'huge' }],
    ['highContrast no booleano', { highContrast: 1 }],
  ])('rechaza %s', (_label, payload) => {
    expect(() => validateSettingsPatch(payload)).toThrow(IpcValidationError);
  });
});

describe('Validación IPC: saveCheckpoint (MatchRecord)', () => {
  it('acepta un MatchRecord válido en progreso y completado', () => {
    const inProgress = makeValidMatch();
    expect(validateMatchRecord(inProgress)).toEqual(inProgress);

    const completed = makeValidMatch({
      status: 'completed',
      completedAt: '2026-12-14T08:30:00.000Z',
      post: { mood: 4, stress: 1 },
    });
    expect(validateMatchRecord(completed)).toEqual(completed);
  });

  it('rechaza autorreportes pre/post fuera de 1..5', () => {
    expect(() => validateMatchRecord(makeValidMatch({ pre: { mood: 0, stress: 3 } }))).toThrow(
      IpcValidationError
    );
    expect(() => validateMatchRecord(makeValidMatch({ pre: { mood: 3, stress: 6 } }))).toThrow(
      IpcValidationError
    );
    expect(() =>
      validateMatchRecord(
        makeValidMatch({
          status: 'completed',
          completedAt: '2026-12-14T08:30:00.000Z',
          post: { mood: 2.5, stress: 3 },
        })
      )
    ).toThrow(IpcValidationError);
  });

  it('rechaza post no nulo en in_progress y post nulo en completed', () => {
    expect(() =>
      validateMatchRecord(makeValidMatch({ status: 'in_progress', post: { mood: 3, stress: 3 } }))
    ).toThrow(IpcValidationError);

    expect(() =>
      validateMatchRecord(
        makeValidMatch({
          status: 'completed',
          completedAt: '2026-12-14T08:30:00.000Z',
          post: null,
        })
      )
    ).toThrow(IpcValidationError);
  });

  it('rechaza cantidad de encuentros distinta de 6 o estilos duplicados', () => {
    expect(() =>
      validateMatchRecord(makeValidMatch({ encounters: makeValidEncounters().slice(0, 5) }))
    ).toThrow(IpcValidationError);

    const dupStyle = makeValidEncounters();
    dupStyle[1].style = 'always_cooperate';
    expect(() => validateMatchRecord(makeValidMatch({ encounters: dupStyle }))).toThrow(
      IpcValidationError
    );
  });

  it('rechaza bloque o roundsTotal incoherentes y estilo de otro bloque', () => {
    const wrongBlock = makeValidEncounters();
    wrongBlock[0].block = 2;
    expect(() => validateMatchRecord(makeValidMatch({ encounters: wrongBlock }))).toThrow(
      IpcValidationError
    );

    const wrongRoundsTotal = makeValidEncounters();
    wrongRoundsTotal[3].roundsTotal = 6;
    expect(() => validateMatchRecord(makeValidMatch({ encounters: wrongRoundsTotal }))).toThrow(
      IpcValidationError
    );

    const wrongStyleBlock = makeValidEncounters();
    wrongStyleBlock[0].style = 'grudger';
    expect(() => validateMatchRecord(makeValidMatch({ encounters: wrongStyleBlock }))).toThrow(
      IpcValidationError
    );
  });

  it('rechaza rondas no consecutivas o fuera de roundsTotal', () => {
    const nonConsecutive = makeValidEncounters();
    nonConsecutive[0].rounds = [
      {
        round: 2,
        studentChoice: 'cooperate',
        partnerChoice: 'cooperate',
        studentPoints: 3,
        partnerPoints: 3,
        betrayal: false,
      },
    ];
    expect(() => validateMatchRecord(makeValidMatch({ encounters: nonConsecutive }))).toThrow(
      IpcValidationError
    );

    const tooManyRounds = makeValidEncounters();
    tooManyRounds[3].rounds = Array.from({ length: 6 }, (_, i) => ({
      round: i + 1,
      studentChoice: 'cooperate',
      partnerChoice: 'cooperate',
      studentPoints: 3,
      partnerPoints: 3,
      betrayal: false,
    }));
    expect(() => validateMatchRecord(makeValidMatch({ encounters: tooManyRounds }))).toThrow(
      IpcValidationError
    );
  });

  it('rechaza puntos incoherentes con PAYOFF_MATRIX o betrayal incoherente', () => {
    const badPoints = makeValidEncounters();
    badPoints[0].rounds[0].studentPoints = 5;
    expect(() => validateMatchRecord(makeValidMatch({ encounters: badPoints }))).toThrow(
      IpcValidationError
    );

    const badBetrayal = makeValidEncounters();
    badBetrayal[0].rounds[1].betrayal = false;
    expect(() => validateMatchRecord(makeValidMatch({ encounters: badBetrayal }))).toThrow(
      IpcValidationError
    );
  });

  it('rechaza randomPlan faltante/inválido en random o presente en otro estilo', () => {
    const missingPlan = makeValidEncounters();
    missingPlan[4].randomPlan = null;
    expect(() => validateMatchRecord(makeValidMatch({ encounters: missingPlan }))).toThrow(
      IpcValidationError
    );

    const shortPlan = makeValidEncounters();
    shortPlan[4].randomPlan = ['cooperate', 'protect'];
    expect(() => validateMatchRecord(makeValidMatch({ encounters: shortPlan }))).toThrow(
      IpcValidationError
    );

    const extraPlan = makeValidEncounters();
    extraPlan[0].randomPlan = ['cooperate', 'protect', 'cooperate', 'protect', 'cooperate'];
    expect(() => validateMatchRecord(makeValidMatch({ encounters: extraPlan }))).toThrow(
      IpcValidationError
    );
  });

  it('rechaza guess inválido y partnerId inválido o repetido', () => {
    const badGuess = makeValidEncounters();
    badGuess[0].guess = 'invented_style' as EncounterRecord['guess'];
    expect(() => validateMatchRecord(makeValidMatch({ encounters: badGuess }))).toThrow(
      IpcValidationError
    );

    const badPartner = makeValidEncounters();
    badPartner[0].partnerId = 'desconocido';
    expect(() => validateMatchRecord(makeValidMatch({ encounters: badPartner }))).toThrow(
      IpcValidationError
    );

    const dupPartner = makeValidEncounters();
    dupPartner[1].partnerId = 'alba';
    expect(() => validateMatchRecord(makeValidMatch({ encounters: dupPartner }))).toThrow(
      IpcValidationError
    );
  });
});
