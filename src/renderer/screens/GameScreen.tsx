import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyRound,
  EM_DASH,
  formatRoundResultText,
  getResumeState,
  recordGuess,
} from '../../logic/index';
import { PARTNER_BY_ID, type PartnerInfo } from '../../shared/partners';
import { PAYOFF_MATRIX } from '../../shared/payoffs';
import { PARTNER_STYLES, UNSURE_LABEL } from '../../shared/styles';
import type {
  Choice,
  EncounterRecord,
  GamePhase,
  GuessOption,
  MatchRecord,
  RoundRecord,
} from '../../shared/types';
import { soundEngine } from '../audio';
import { Button, PartnerAvatar, ScreenLayout } from '../components';
import './GameScreen.css';

const ACTION_DEBOUNCE_MS = 180;
const GUESS_OPTIONS: readonly GuessOption[] = [
  ...PARTNER_STYLES.map((style) => style.id),
  'unsure',
];

export interface GameScreenProps {
  match: MatchRecord | null;
  reduceMotion?: boolean;
  onExitToMenu: () => void;
  onSaveCheckpoint?: (updated: MatchRecord) => Promise<void>;
  onFinishEncounters?: () => void;
}

type ResultOutcomeKind =
  | 'mutual-cooperate'
  | 'betrayal'
  | 'student-protect'
  | 'mutual-protect';

function getResultOutcomeKind(round: RoundRecord): ResultOutcomeKind {
  if (round.studentChoice === 'cooperate' && round.partnerChoice === 'cooperate') {
    return 'mutual-cooperate';
  }
  if (round.studentChoice === 'cooperate' && round.partnerChoice === 'protect') {
    return 'betrayal';
  }
  if (round.studentChoice === 'protect' && round.partnerChoice === 'cooperate') {
    return 'student-protect';
  }
  return 'mutual-protect';
}

function ChoiceIcon({ choice }: { choice: Choice }): React.ReactElement {
  if (choice === 'cooperate') {
    return (
      <svg
        className="game-choice-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 12.5l2.5 2.5 4.5-5" />
      </svg>
    );
  }
  return (
    <svg
      className="game-choice-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
    </svg>
  );
}

function ResultOutcomeIcon({
  kind,
}: {
  kind: ResultOutcomeKind;
}): React.ReactElement {
  switch (kind) {
    case 'mutual-cooperate':
      return (
        <svg
          className="game-result-summary-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="12" r="6" />
          <circle cx="15" cy="12" r="6" />
        </svg>
      );
    case 'betrayal':
      return (
        <svg
          className="game-result-summary-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3L2 20h20L12 3z" />
          <path d="M12 9v5" />
          <circle cx="12" cy="17" r="0.8" fill="currentColor" />
        </svg>
      );
    case 'student-protect':
      return (
        <svg
          className="game-result-summary-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
          <path d="M9.5 12h5" />
        </svg>
      );
    case 'mutual-protect':
      return (
        <svg
          className="game-result-summary-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M9 12h6" />
        </svg>
      );
  }
}

export function GameScreen({
  match,
  reduceMotion = false,
  onExitToMenu,
  onSaveCheckpoint,
  onFinishEncounters,
}: GameScreenProps): React.ReactElement {
  const [localMatch, setLocalMatch] = useState<MatchRecord | null>(match);
  const initialResume = useMemo(
    () => (match ? getResumeState([match]) : null),
    [match?.id],
  );
  const [encounterIndex, setEncounterIndex] = useState<number>(() =>
    initialResume ? initialResume.encounterIndex : 1,
  );
  const [phase, setPhase] = useState<GamePhase>(() =>
    initialResume && initialResume.phase ? initialResume.phase : 'intro',
  );
  const [selectedGuess, setSelectedGuess] = useState<GuessOption | null>(null);

  const lastActionAtRef = useRef<number>(-Infinity);
  const guessOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pauseBtnRef = useRef<HTMLButtonElement | null>(null);
  const onFinishEncountersRef = useRef(onFinishEncounters);

  useEffect(() => {
    onFinishEncountersRef.current = onFinishEncounters;
  }, [onFinishEncounters]);

  useEffect(() => {
    setLocalMatch(match);
  }, [match]);

  useEffect(() => {
    if (!match) {
      return;
    }
    const resume = getResumeState([match]);
    if (!resume) {
      return;
    }
    if (resume.destination === 'POST') {
      onFinishEncountersRef.current?.();
      return;
    }
    setEncounterIndex(resume.encounterIndex);
    setPhase(resume.phase);
    setSelectedGuess(null);
    // Solo reinicializar fase/encuentro al cambiar de partida (match.id), nunca en checkpoints intermedios
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.id]);

  const encounter: EncounterRecord | null = useMemo(() => {
    if (!localMatch) {
      return null;
    }
    return (
      localMatch.encounters.find((e) => e.index === encounterIndex) ??
      localMatch.encounters[0] ??
      null
    );
  }, [localMatch, encounterIndex]);

  const canTriggerAction = useCallback((): boolean => {
    const now = Date.now();
    if (now - lastActionAtRef.current < ACTION_DEBOUNCE_MS) {
      return false;
    }
    lastActionAtRef.current = now;
    return true;
  }, []);

  const handlePauseAndExit = useCallback(() => {
    soundEngine.play('click');
    onExitToMenu();
  }, [onExitToMenu]);

  const handleStartEncounter = useCallback(() => {
    if (phase !== 'intro' || !canTriggerAction()) {
      return;
    }
    soundEngine.play('click');
    setPhase('decide');
  }, [phase, canTriggerAction]);

  const handleChoose = useCallback(
    (choice: Choice) => {
      if (phase !== 'decide' || !localMatch || !encounter || !canTriggerAction()) {
        return;
      }
      if (encounter.rounds.length >= encounter.roundsTotal) {
        return;
      }

      const updatedMatch = applyRound(localMatch, encounter.index, choice);
      setLocalMatch(updatedMatch);
      setPhase('result');
      soundEngine.play('decision');
      soundEngine.play('result');
      void Promise.resolve(onSaveCheckpoint?.(updatedMatch)).catch(() => {
        // Error manejado por el estado superior si existe
      });
    },
    [phase, localMatch, encounter, canTriggerAction, onSaveCheckpoint],
  );

  const handleNextFromResult = useCallback(() => {
    if (phase !== 'result' || !encounter || !canTriggerAction()) {
      return;
    }
    if (encounter.rounds.length < encounter.roundsTotal) {
      soundEngine.play('click');
      setPhase('decide');
    } else {
      soundEngine.play('encounterEnd');
      setSelectedGuess(null);
      setPhase('guess');
    }
  }, [phase, encounter, canTriggerAction]);

  const handleConfirmGuess = useCallback(() => {
    if (
      phase !== 'guess' ||
      !localMatch ||
      !encounter ||
      !selectedGuess ||
      !canTriggerAction()
    ) {
      return;
    }

    const updatedMatch = recordGuess(localMatch, encounter.index, selectedGuess);
    setLocalMatch(updatedMatch);
    soundEngine.play('encounterEnd');
    void Promise.resolve(onSaveCheckpoint?.(updatedMatch)).catch(() => {
      // Error manejado por el estado superior si existe
    });

    if (encounter.index < localMatch.encounters.length) {
      setEncounterIndex(encounter.index + 1);
      setSelectedGuess(null);
      setPhase('intro');
    } else {
      onFinishEncounters?.();
    }
  }, [
    phase,
    localMatch,
    encounter,
    selectedGuess,
    canTriggerAction,
    onSaveCheckpoint,
    onFinishEncounters,
  ]);

  const handleSelectGuessOption = useCallback((option: GuessOption) => {
    soundEngine.play('click');
    setSelectedGuess(option);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!localMatch || !encounter) {
        return;
      }
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const target = event.target;
      const isPauseButton =
        target instanceof Node &&
        pauseBtnRef.current !== null &&
        (target === pauseBtnRef.current || pauseBtnRef.current.contains(target));

      if (phase === 'decide') {
        if (event.key === 'c' || event.key === 'C') {
          event.preventDefault();
          handleChoose('cooperate');
          return;
        }
        if (event.key === 'p' || event.key === 'P') {
          event.preventDefault();
          handleChoose('protect');
          return;
        }
        return;
      }

      if (phase === 'intro') {
        if ((event.key === 'Enter' || event.key === ' ') && !isPauseButton) {
          event.preventDefault();
          handleStartEncounter();
        }
        return;
      }

      if (phase === 'result') {
        if ((event.key === 'Enter' || event.key === ' ') && !isPauseButton) {
          event.preventDefault();
          handleNextFromResult();
        }
        return;
      }

      if (phase === 'guess') {
        const optionIdx = guessOptionRefs.current.findIndex(
          (el) => el !== null && el === target,
        );

        if (
          event.key === 'ArrowRight' ||
          event.key === 'ArrowDown' ||
          event.key === 'ArrowLeft' ||
          event.key === 'ArrowUp'
        ) {
          event.preventDefault();
          const currentIdx =
            optionIdx >= 0
              ? optionIdx
              : selectedGuess
                ? GUESS_OPTIONS.indexOf(selectedGuess)
                : -1;
          const step =
            event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
          const nextIdx =
            currentIdx < 0
              ? 0
              : (currentIdx + step + GUESS_OPTIONS.length) % GUESS_OPTIONS.length;
          const nextOpt = GUESS_OPTIONS[nextIdx];
          setSelectedGuess(nextOpt);
          soundEngine.play('click');
          guessOptionRefs.current[nextIdx]?.focus();
          return;
        }

        if (event.key === 'Enter' && !isPauseButton) {
          if (optionIdx >= 0) {
            const focusedOpt = GUESS_OPTIONS[optionIdx];
            if (selectedGuess !== focusedOpt) {
              event.preventDefault();
              handleSelectGuessOption(focusedOpt);
              return;
            }
          }
          if (selectedGuess) {
            event.preventDefault();
            handleConfirmGuess();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    selectedGuess,
    handleChoose,
    handleStartEncounter,
    handleNextFromResult,
    handleSelectGuessOption,
    handleConfirmGuess,
  ]);

  if (!localMatch || !encounter) {
    return (
      <ScreenLayout
        title="PARTIDA"
        footerLeft={
          <Button variant="danger" onClick={handlePauseAndExit}>
            Pausar y salir al menú
          </Button>
        }
      >
        <div className="game-empty-state">
          <p>No hay una partida activa para mostrar.</p>
          <Button variant="primary" onClick={handlePauseAndExit}>
            Volver al menú
          </Button>
        </div>
      </ScreenLayout>
    );
  }

  const partnerInfo: PartnerInfo | undefined =
    PARTNER_BY_ID[encounter.partnerId as PartnerInfo['id']];
  const partnerName = partnerInfo?.name ?? encounter.partnerId;
  const partnerUpper = partnerName.toUpperCase();

  const blockLabel = encounter.block === 1 ? 'BASE' : 'AVANZADO';
  const headerTitle =
    phase === 'intro'
      ? `BLOQUE ${encounter.block} · ${blockLabel} · COMPAÑERO ${encounter.index} DE 6`
      : `BLOQUE ${encounter.block} · COMPAÑERO ${encounter.index} DE 6 · ${partnerUpper}`;

  const currentRoundNumber =
    phase === 'result'
      ? Math.max(1, encounter.rounds.length)
      : Math.min(encounter.roundsTotal, encounter.rounds.length + 1);

  const filledDotsCount =
    phase === 'intro'
      ? 0
      : phase === 'guess'
        ? encounter.roundsTotal
        : currentRoundNumber;

  const headerRightText =
    phase === 'intro'
      ? `${encounter.roundsTotal} rondas`
      : phase === 'guess'
        ? 'encuentro terminado'
        : `Ronda ${currentRoundNumber} de ${encounter.roundsTotal}`;

  const headerRight = (
    <div className="game-header-progress">
      <span className="game-header-round-text">{headerRightText}</span>
      <div className="game-header-dots" aria-hidden="true">
        {Array.from({ length: encounter.roundsTotal }, (_, idx) => (
          <span
            key={idx}
            className={`game-header-dot ${idx < filledDotsCount ? 'is-filled' : ''}`}
          />
        ))}
      </div>
    </div>
  );

  const footerLeft = (
    <button
      ref={pauseBtnRef}
      type="button"
      className="btn btn-danger"
      onClick={handlePauseAndExit}
    >
      Pausar y salir al menú
    </button>
  );

  let footerRight: React.ReactNode = null;
  if (phase === 'intro') {
    footerRight = (
      <Button
        key="intro-start"
        variant="primary"
        kbdHint="Enter"
        onClick={handleStartEncounter}
      >
        Empezar a jugar
      </Button>
    );
  } else if (phase === 'result') {
    const isLastRound = encounter.rounds.length >= encounter.roundsTotal;
    footerRight = (
      <Button
        key="result-next"
        variant="primary"
        kbdHint="Enter"
        onClick={handleNextFromResult}
      >
        {isLastRound ? 'Elegir estilo' : 'Siguiente ronda'}
      </Button>
    );
  } else if (phase === 'guess') {
    const isLastEncounter = encounter.index >= localMatch.encounters.length;
    footerRight = (
      <Button
        key="guess-confirm"
        variant="primary"
        kbdHint="Enter"
        disabled={!selectedGuess}
        onClick={handleConfirmGuess}
      >
        {isLastEncounter ? 'Terminar partida' : 'Siguiente compañero'}
      </Button>
    );
  }

  const lastRound =
    encounter.rounds.length > 0
      ? encounter.rounds[encounter.rounds.length - 1]
      : null;

  const stageAnimateClass = !reduceMotion ? 'game-stage-animate' : '';
  const resultAnimateClass = !reduceMotion ? 'game-result-animate' : '';

  return (
    <ScreenLayout
      title={headerTitle}
      headerRight={headerRight}
      footerLeft={footerLeft}
      footerRight={footerRight}
    >
      <div className="game-grid">
        <section
          key={`${encounter.index}-${phase === 'intro' ? 'intro' : 'active'}`}
          className={`game-main-card ${stageAnimateClass}`.trim()}
          aria-label={`Encuentro con ${partnerName}`}
        >
          <PartnerAvatar partnerId={encounter.partnerId} size="lg" />

          {phase === 'intro' && (
            <>
              <h2 className="game-phase-title">
                {encounter.block === 2
                  ? `Bloque 2 · Ahora juegas con ${partnerName}`
                  : `Ahora juegas con ${partnerName}`}
              </h2>
              <div className="game-intro-box">
                {encounter.block === 2
                  ? `${encounter.roundsTotal} rondas · estilos más difíciles de descubrir; alguno puede cambiar a mitad del encuentro`
                  : `${encounter.roundsTotal} rondas · observa cómo responde a tus decisiones`}
              </div>
            </>
          )}

          {phase === 'decide' && (
            <>
              <p className="game-partner-name">{partnerName}</p>
              <h2 className="game-phase-title">¿Qué decides en esta ronda?</h2>
              <div className="game-decide-actions">
                <button
                  type="button"
                  className="game-choice-btn game-choice-btn--cooperate"
                  onClick={() => handleChoose('cooperate')}
                >
                  <ChoiceIcon choice="cooperate" />
                  <span>Cooperar</span>
                  <kbd className="game-choice-kbd">C</kbd>
                </button>
                <button
                  type="button"
                  className="game-choice-btn game-choice-btn--protect"
                  onClick={() => handleChoose('protect')}
                >
                  <ChoiceIcon choice="protect" />
                  <span>Protegerme</span>
                  <kbd className="game-choice-kbd">P</kbd>
                </button>
              </div>
              <p className="game-decide-note">
                {partnerName} elige al mismo tiempo que tú.
              </p>
            </>
          )}

          {phase === 'result' && lastRound && (
            <>
              <p className="game-partner-name">{partnerName}</p>
              <div className={`game-result-row ${resultAnimateClass}`.trim()}>
                <div className="game-result-card game-result-card--student">
                  <span className="game-result-who">TÚ</span>
                  <div className="game-result-decision">
                    <ChoiceIcon choice={lastRound.studentChoice} />
                    <span>
                      {lastRound.studentChoice === 'cooperate'
                        ? 'Cooperaste'
                        : 'Te protegiste'}
                    </span>
                  </div>
                  <div className="game-result-points game-result-points--student">
                    +{lastRound.studentPoints}
                  </div>
                </div>

                <span className="game-result-sep">y</span>

                <div className="game-result-card game-result-card--partner">
                  <span className="game-result-who">{partnerUpper}</span>
                  <div className="game-result-decision">
                    <ChoiceIcon choice={lastRound.partnerChoice} />
                    <span>
                      {lastRound.partnerChoice === 'cooperate'
                        ? 'Cooperó'
                        : 'Se protegió'}
                    </span>
                  </div>
                  <div className="game-result-points game-result-points--partner">
                    +{lastRound.partnerPoints}
                  </div>
                </div>
              </div>

              {(() => {
                const outcomeKind = getResultOutcomeKind(lastRound);
                return (
                  <div
                    className={`game-result-summary game-result-summary--${outcomeKind} ${resultAnimateClass}`.trim()}
                    aria-live="polite"
                    role="status"
                  >
                    <ResultOutcomeIcon kind={outcomeKind} />
                    <span>{formatRoundResultText(lastRound, partnerName)}</span>
                  </div>
                );
              })()}
            </>
          )}

          {phase === 'guess' && (
            <>
              <h2 className="game-phase-title">
                ¿Cómo crees que juega {partnerName}?
              </h2>
              <div
                className="game-guess-grid"
                role="radiogroup"
                aria-label={`¿Cómo crees que juega ${partnerName}?`}
              >
                {PARTNER_STYLES.map((style, idx) => {
                  const isSelected = selectedGuess === style.id;
                  return (
                    <button
                      key={style.id}
                      ref={(el) => {
                        guessOptionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={`game-guess-card ${isSelected ? 'is-selected' : ''}`.trim()}
                      onClick={() => handleSelectGuessOption(style.id)}
                    >
                      <span className="game-guess-card-title">{style.name}</span>
                      <span className="game-guess-card-desc">
                        {style.description}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                ref={(el) => {
                  guessOptionRefs.current[PARTNER_STYLES.length] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selectedGuess === 'unsure'}
                className={`game-guess-unsure ${selectedGuess === 'unsure' ? 'is-selected' : ''}`.trim()}
                onClick={() => handleSelectGuessOption('unsure')}
              >
                {UNSURE_LABEL} · Prefiero no elegir un estilo.
              </button>
            </>
          )}
        </section>

        <aside className="game-sidebar" aria-label="Historial y tabla de puntos">
          <div className="game-side-card">
            <div className="data-table-wrap">
              <table className="data-table game-side-table">
                <thead>
                  <tr>
                    <th scope="col">R</th>
                    <th scope="col">TÚ</th>
                    <th scope="col">{partnerUpper}</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: encounter.roundsTotal }, (_, idx) => {
                    const roundNum = idx + 1;
                    const played = encounter.rounds[idx];
                    const isCurrentDecide =
                      phase === 'decide' && roundNum === encounter.rounds.length + 1;

                    let studentCell: React.ReactNode = EM_DASH;
                    let partnerCell: React.ReactNode = EM_DASH;

                    if (played) {
                      studentCell =
                        played.studentChoice === 'cooperate'
                          ? 'Cooperaste'
                          : 'Te protegiste';
                      partnerCell =
                        played.partnerChoice === 'cooperate'
                          ? 'Cooperó'
                          : 'Se protegió';
                    } else if (isCurrentDecide) {
                      studentCell = <span className="game-history-now">Ahora</span>;
                    }

                    return (
                      <tr key={roundNum}>
                        <td>{roundNum}</td>
                        <td>{studentCell}</td>
                        <td>{partnerCell}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="game-side-card">
            <div className="data-table-wrap">
              <table className="data-table game-side-table">
                <thead>
                  <tr>
                    <th scope="col" aria-label="Tu decisión" />
                    <th scope="col">{partnerName} coopera</th>
                    <th scope="col">{partnerName} se protege</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Cooperas</th>
                    <td>
                      {PAYOFF_MATRIX.cooperate.cooperate.studentPoints} ·{' '}
                      {PAYOFF_MATRIX.cooperate.cooperate.partnerPoints}
                    </td>
                    <td>
                      {PAYOFF_MATRIX.cooperate.protect.studentPoints} ·{' '}
                      {PAYOFF_MATRIX.cooperate.protect.partnerPoints}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Te proteges</th>
                    <td>
                      {PAYOFF_MATRIX.protect.cooperate.studentPoints} ·{' '}
                      {PAYOFF_MATRIX.protect.cooperate.partnerPoints}
                    </td>
                    <td>
                      {PAYOFF_MATRIX.protect.protect.studentPoints} ·{' '}
                      {PAYOFF_MATRIX.protect.protect.partnerPoints}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="game-payoff-note">
              Primero tus puntos, después los de {partnerName}.
            </p>
          </div>
        </aside>
      </div>
    </ScreenLayout>
  );
}
