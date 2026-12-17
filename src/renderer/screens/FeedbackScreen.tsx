import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatBetrayalResponse,
  formatPercent,
  formatSelfReportChange,
  selectFeedback,
} from '../../logic/index';
import { PARTNER_BY_ID, type PartnerInfo } from '../../shared/partners';
import { PARTNER_STYLE_BY_ID, UNSURE_LABEL } from '../../shared/styles';
import type { EncounterRecord, MatchRecord } from '../../shared/types';
import {
  BackButton,
  Button,
  DataTable,
  MetricCard,
  ScreenLayout,
} from '../components';

export interface FeedbackScreenProps {
  match: MatchRecord;
  onBackToMenu: () => void;
  onPlayAgain: () => void;
}

function getPartnerName(partnerId: string): string {
  const info = PARTNER_BY_ID[partnerId as PartnerInfo['id']];
  return info ? info.name : partnerId;
}

export function FeedbackScreen({
  match,
  onBackToMenu,
  onPlayAgain,
}: FeedbackScreenProps): React.ReactElement {
  const [view, setView] = useState<'summary' | 'complete'>('summary');
  const [showRoundsDetail, setShowRoundsDetail] = useState(false);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const prevViewRef = useRef<'summary' | 'complete' | null>(null);
  const prevMatchIdRef = useRef<string>(match.id);

  useEffect(() => {
    setView('summary');
    setShowRoundsDetail(false);
  }, [match.id]);

  useEffect(() => {
    const matchChanged = prevMatchIdRef.current !== match.id;
    prevMatchIdRef.current = match.id;

    if (prevViewRef.current === null || matchChanged) {
      prevViewRef.current = view;
      return;
    }

    if (prevViewRef.current !== view) {
      prevViewRef.current = view;
      const firstControl = screenRef.current?.querySelector<HTMLButtonElement>(
        '.screen-header-left button',
      );
      firstControl?.focus();
    }
  }, [view, match.id]);

  useEffect(() => {
    if (view !== 'summary') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Enter' &&
        !event.defaultPrevented &&
        !event.repeat &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const activeEl = document.activeElement;
        if (
          activeEl?.closest(
            'button, a, input, select, textarea, [role="button"]',
          )
        ) {
          return;
        }
        event.preventDefault();
        setView('complete');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [view]);

  const messages = useMemo(() => selectFeedback(match), [match]);

  const totalRounds = useMemo(
    () => match.encounters.reduce((acc, e) => acc + e.rounds.length, 0),
    [match.encounters],
  );
  const coopRounds = useMemo(
    () =>
      match.encounters.reduce(
        (acc, e) =>
          acc + e.rounds.filter((r) => r.studentChoice === 'cooperate').length,
        0,
      ),
    [match.encounters],
  );

  const cooperatorEncounters = useMemo(
    () =>
      match.encounters.filter(
        (e) => e.style === 'always_cooperate' || e.style === 'reciprocal',
      ),
    [match.encounters],
  );
  const cooperatorNames = useMemo(
    () => cooperatorEncounters.map((e) => getPartnerName(e.partnerId)).join(' y '),
    [cooperatorEncounters],
  );
  const trustTotalRounds = useMemo(
    () => cooperatorEncounters.reduce((acc, e) => acc + e.rounds.length, 0),
    [cooperatorEncounters],
  );
  const trustCoopRounds = useMemo(
    () =>
      cooperatorEncounters.reduce(
        (acc, e) =>
          acc + e.rounds.filter((r) => r.studentChoice === 'cooperate').length,
        0,
      ),
    [cooperatorEncounters],
  );

  const coopValue = formatPercent(match.metrics.cooperationRate);
  const coopSubtitle = `cooperaste en ${coopRounds} de ${totalRounds} rondas`;
  const betrayalDisplay = formatBetrayalResponse(match.metrics.betrayalResponses);
  const betrayalTotal =
    match.metrics.betrayalResponses.cooperated +
    match.metrics.betrayalResponses.protected;
  const betrayalSubtitle =
    betrayalTotal > 0
      ? 'veces volviste a cooperar en la ronda siguiente'
      : betrayalDisplay.description;

  const coopPct = Math.round(match.metrics.cooperationRate * 100);
  const isLowCoop = coopPct <= 33;
  const coopLevelLabel =
    coopPct >= 67
      ? 'nivel alto'
      : isLowCoop
        ? 'nivel bajo'
        : 'nivel medio';
  const coopAriaLabel = `Nivel de cooperación: ${coopValue} (${coopLevelLabel}), ${coopSubtitle}`;
  const betrayalAriaLabel =
    betrayalTotal > 0
      ? `Respuesta ante una traición: ${betrayalDisplay.value}, ${betrayalSubtitle}`
      : `Respuesta ante una traición: sin datos, ${betrayalSubtitle}`;

  if (view === 'summary') {
    return (
      <div className="feedback-screen" ref={screenRef}>
        <ScreenLayout
          title="RESULTADOS"
          headerLeft={<BackButton onClick={onBackToMenu} />}
          bodyClassName="screen-body--feedback"
          footerLeft={
            <Button variant="secondary" onClick={onPlayAgain}>
              Jugar otra partida
            </Button>
          }
          footerRight={
            <Button
              variant="primary"
              kbdHint="Enter"
              onClick={() => setView('complete')}
            >
              Ver resultados completos
            </Button>
          }
        >
          <div className="feedback-summary-view">
            <div
              className="feedback-summary-cards"
              role="group"
              aria-label="Indicadores principales"
            >
              <MetricCard
                label="Nivel de cooperación"
                value={coopValue}
                subtitle={coopSubtitle}
                ariaLabel={coopAriaLabel}
                tone={isLowCoop ? 'summary-alert' : 'yellow'}
                valueColor={isLowCoop ? undefined : 'var(--text)'}
              />
              <MetricCard
                label="Respuesta ante una traición"
                value={betrayalDisplay.value}
                subtitle={betrayalSubtitle}
                ariaLabel={betrayalAriaLabel}
                tone="summary-teal"
                valueColor={betrayalTotal > 0 ? 'var(--primary)' : undefined}
              />
            </div>

            <section
              className="feedback-summary-message"
              aria-label="Resumen de cooperación"
            >
              <p>{messages.cooperation}</p>
            </section>
          </div>
        </ScreenLayout>
      </div>
    );
  }

  return (
    <div className="feedback-screen" ref={screenRef}>
      <ScreenLayout
        title="RESULTADOS"
        headerLeft={<BackButton label="Volver" onClick={() => setView('summary')} />}
        bodyClassName="screen-body--feedback"
        footerLeft={
          <Button variant="secondary" onClick={onBackToMenu}>
            Volver al menú
          </Button>
        }
        footerCenter={
          <Button variant="primary" onClick={onPlayAgain}>
            Jugar otra partida
          </Button>
        }
      >
        <div className="feedback-cards-grid">
          <MetricCard
            label="Puntaje individual"
            value={String(match.metrics.individualScore)}
            subtitle="de 165 posibles"
            tone="salmon"
            valueColor="var(--primary)"
          />
          <MetricCard
            label="Puntaje grupal"
            value={`${match.metrics.groupScore} / ${match.metrics.groupScoreMax}`}
            subtitle="tú y tus compañeros juntos"
            tone="teal"
            valueColor="var(--cooperate-dark)"
          />
          <MetricCard
            label="Nivel de cooperación"
            value={coopValue}
            subtitle={coopSubtitle}
            ariaLabel={coopAriaLabel}
            tone={isLowCoop ? 'alert' : 'yellow'}
            valueColor={isLowCoop ? 'var(--text-inverse)' : 'var(--text)'}
          />
          <MetricCard
            label="Confianza con quien coopera"
            value={formatPercent(match.metrics.trustWithCooperators)}
            subtitle={`cooperaste en ${trustCoopRounds} de ${trustTotalRounds} rondas con ${cooperatorNames}`}
            tone="violet"
            valueColor="var(--protect)"
          />
          <MetricCard
            label="Respuesta ante una traición"
            value={betrayalDisplay.value}
            subtitle={betrayalSubtitle}
            ariaLabel={betrayalAriaLabel}
            tone="teal"
            valueColor="var(--primary)"
          />
        </div>

        <div className="feedback-summary-strip">
          Estado de ánimo:{' '}
          {formatSelfReportChange(match.pre.mood, match.post?.mood ?? null)} ·
          Estrés o frustración:{' '}
          {formatSelfReportChange(match.pre.stress, match.post?.stress ?? null)} ·
          Estilos identificados: {match.metrics.stylesIdentified} de 6
        </div>

        <div className="feedback-main-grid">
          <section
            className="feedback-messages-card"
            aria-label="Observaciones de la partida"
          >
            <p>1. {messages.cooperation}</p>
            <p>2. {messages.trustWithCooperators}</p>
            <p>3. {messages.betrayalResponse}</p>
            <p>4. {messages.switcherAdjustment}</p>
          </section>

          <div>
            <DataTable<EncounterRecord>
              className="feedback-table"
              getRowKey={(enc) => `${match.id}-${enc.index}`}
              rows={match.encounters}
              columns={[
                {
                  key: 'block',
                  header: 'Bloque',
                  render: (enc) => enc.block,
                },
                {
                  key: 'partner',
                  header: 'Compañero',
                  render: (enc) => getPartnerName(enc.partnerId),
                },
                {
                  key: 'style',
                  header: 'Su estilo',
                  render: (enc) => PARTNER_STYLE_BY_ID[enc.style].name,
                },
                {
                  key: 'guess',
                  header: 'Tú supusiste',
                  render: (enc) => {
                    if (enc.guess === null || enc.guess === 'unsure') {
                      return <span className="guess-unsure">{UNSURE_LABEL}</span>;
                    }
                    const guessName = PARTNER_STYLE_BY_ID[enc.guess].name;
                    const matches = enc.guess === enc.style;
                    return (
                      <span className={matches ? 'guess-match' : 'guess-mismatch'}>
                        {guessName} · {matches ? 'coincide' : 'no coincide'}
                      </span>
                    );
                  },
                },
                {
                  key: 'coop',
                  header: 'Cooperaste',
                  render: (enc) => {
                    const coopCount = enc.rounds.filter(
                      (r) => r.studentChoice === 'cooperate',
                    ).length;
                    return `${coopCount} de ${enc.roundsTotal}`;
                  },
                },
                {
                  key: 'studentPts',
                  header: 'Tú',
                  render: (enc) =>
                    enc.rounds.reduce((acc, r) => acc + r.studentPoints, 0),
                },
                {
                  key: 'partnerPts',
                  header: 'Él o ella',
                  render: (enc) =>
                    enc.rounds.reduce((acc, r) => acc + r.partnerPoints, 0),
                },
              ]}
            />

            <button
              type="button"
              className="feedback-rounds-toggle"
              aria-expanded={showRoundsDetail}
              onClick={() => setShowRoundsDetail((prev) => !prev)}
            >
              Estilos identificados: {match.metrics.stylesIdentified} de 6 ·{' '}
              {showRoundsDetail
                ? 'Ocultar detalle por ronda ▴'
                : 'Ver detalle por ronda ▾'}
            </button>

            {showRoundsDetail ? (
              <div className="rounds-detail-panel">
                {match.encounters.map((enc) => (
                  <div key={enc.index} className="rounds-detail-encounter">
                    <div className="rounds-detail-encounter-title">
                      Bloque {enc.block} · {getPartnerName(enc.partnerId)} (
                      {PARTNER_STYLE_BY_ID[enc.style].name})
                    </div>
                    <div className="rounds-detail-chips">
                      {enc.rounds.map((r) => (
                        <span
                          key={r.round}
                          className={`round-chip${r.betrayal ? ' is-betrayal' : ''}`}
                        >
                          R{r.round}:{' '}
                          {r.studentChoice === 'cooperate'
                            ? 'Cooperaste'
                            : 'Te protegiste'}{' '}
                          / Otro:{' '}
                          {r.partnerChoice === 'cooperate'
                            ? 'Cooperó'
                            : 'Se protegió'}{' '}
                          ({r.studentPoints}–{r.partnerPoints})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </ScreenLayout>
    </div>
  );
}
