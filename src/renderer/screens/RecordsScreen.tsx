import React, { useMemo, useState } from 'react';
import {
  EM_DASH,
  formatBetrayalResponse,
  formatPercent,
  formatSelfReportChange,
} from '../../logic/index';
import { PARTNER_BY_ID, type PartnerInfo } from '../../shared/partners';
import { PARTNER_STYLE_BY_ID, UNSURE_LABEL } from '../../shared/styles';
import type { EncounterRecord, MatchRecord } from '../../shared/types';
import { BackButton, Button, DataTable, ScreenLayout } from '../components';

export interface RecordsScreenProps {
  matches: MatchRecord[];
  onBack: () => void;
  onOpenFeedback: (match: MatchRecord) => void;
}

function formatMatchDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return EM_DASH;
  }
  const dayMonth = date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
  const time = date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${dayMonth} · ${time}`;
}

function getPartnerName(partnerId: string): string {
  const info = PARTNER_BY_ID[partnerId as PartnerInfo['id']];
  return info ? info.name : partnerId;
}

function renderGuessCell(
  enc: EncounterRecord,
  revealStyle: boolean,
): React.ReactNode {
  if (enc.guess === null) {
    return EM_DASH;
  }
  if (enc.guess === 'unsure') {
    return <span className="guess-unsure">{UNSURE_LABEL}</span>;
  }
  const guessName = PARTNER_STYLE_BY_ID[enc.guess].name;
  if (!revealStyle) {
    return guessName;
  }
  const matchesReal = enc.guess === enc.style;
  return (
    <span className={matchesReal ? 'guess-match' : 'guess-mismatch'}>
      {guessName} · {matchesReal ? 'coincide' : 'no coincide'}
    </span>
  );
}

export function RecordsScreen({
  matches,
  onBack,
  onOpenFeedback,
}: RecordsScreenProps): React.ReactElement {
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [showRoundsDetail, setShowRoundsDetail] = useState(false);

  const selectedMatch = useMemo(
    () => matches.find((m) => m.id === selectedMatchId) ?? null,
    [matches, selectedMatchId],
  );

  const completedMatches = useMemo(
    () => matches.filter((m) => m.status === 'completed'),
    [matches],
  );

  const avgCooperation = useMemo(() => {
    if (completedMatches.length === 0) {
      return null;
    }
    const sum = completedMatches.reduce(
      (acc, m) => acc + m.metrics.cooperationRate,
      0,
    );
    return sum / completedMatches.length;
  }, [completedMatches]);

  const latestMatch = matches[0] ?? null;

  if (selectedMatch) {
    const isCompleted = selectedMatch.status === 'completed';
    const visibleEncounters = isCompleted
      ? selectedMatch.encounters
      : selectedMatch.encounters.filter(
          (e) => e.rounds.length > 0 || e.guess !== null,
        );

    return (
      <ScreenLayout
        title="VER AVANCE · DETALLE"
        headerRight={`${formatMatchDate(selectedMatch.startedAt)} · ${
          isCompleted ? 'Completada' : 'En curso'
        }`}
        footerLeft={
          <Button
            variant="secondary"
            onClick={() => {
              setSelectedMatchId(null);
              setShowRoundsDetail(false);
            }}
          >
            Volver a la lista
          </Button>
        }
        footerRight={
          isCompleted ? (
            <Button
              variant="primary"
              onClick={() => onOpenFeedback(selectedMatch)}
            >
              Ver retroalimentación
            </Button>
          ) : (
            <BackButton onClick={onBack} />
          )
        }
      >
        <h2 className="records-section-title">Detalle por compañero</h2>
        <DataTable<EncounterRecord>
          getRowKey={(enc) => `${selectedMatch.id}-${enc.index}`}
          rows={visibleEncounters}
          emptyMessage="Aún no hay rondas jugadas en esta partida."
          columns={[
            {
              key: 'block',
              header: 'Bloque',
              render: (enc) => <strong>{enc.block}</strong>,
            },
            {
              key: 'partner',
              header: 'Compañero',
              render: (enc) => getPartnerName(enc.partnerId),
            },
            {
              key: 'style',
              header: 'Estilo',
              render: (enc) =>
                isCompleted ? PARTNER_STYLE_BY_ID[enc.style].name : EM_DASH,
            },
            {
              key: 'guess',
              header: 'Supusiste',
              render: (enc) => renderGuessCell(enc, isCompleted),
            },
            {
              key: 'coop',
              header: 'Cooperaste',
              render: (enc) => {
                const coopCount = enc.rounds.filter(
                  (r) => r.studentChoice === 'cooperate',
                ).length;
                return `${coopCount} de ${enc.rounds.length}`;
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

        {visibleEncounters.some((e) => e.rounds.length > 0) ? (
          <div>
            <button
              type="button"
              className="feedback-rounds-toggle"
              aria-expanded={showRoundsDetail}
              onClick={() => setShowRoundsDetail((prev) => !prev)}
            >
              {showRoundsDetail
                ? 'Ocultar detalle por ronda ▴'
                : 'Ver detalle por ronda ▾'}
            </button>

            {showRoundsDetail ? (
              <div className="rounds-detail-panel">
                {visibleEncounters
                  .filter((e) => e.rounds.length > 0)
                  .map((enc) => (
                    <div key={enc.index} className="rounds-detail-encounter">
                      <div className="rounds-detail-encounter-title">
                        Bloque {enc.block} · {getPartnerName(enc.partnerId)}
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
        ) : null}
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      title="VER AVANCE"
      footerRight={<BackButton onClick={onBack} />}
    >
      <h2 className="records-section-title">Resumen de partidas</h2>
      <div className="records-summary-grid">
        <div className="records-summary-card records-summary-card--matches">
          <div className="metric-card-header">
            <span className="metric-card-label">Partidas</span>
          </div>
          <div
            className="records-summary-value"
            style={{ color: 'var(--protect)' }}
          >
            {matches.length}
          </div>
        </div>

        <div className="records-summary-card records-summary-card--coop">
          <div className="metric-card-header">
            <span className="metric-card-label">Promedio cooperación</span>
          </div>
          <div
            className="records-summary-value"
            style={{ color: 'var(--cooperate-dark)' }}
          >
            {formatPercent(avgCooperation)}
          </div>
        </div>

        <div className="records-summary-card records-summary-card--mood">
          <div className="metric-card-header">
            <span className="metric-card-label">Ánimo</span>
            <span className="metric-card-tag">Última partida</span>
          </div>
          <div
            className="records-summary-value"
            style={{ color: 'var(--records-amber)' }}
          >
            {latestMatch
              ? formatSelfReportChange(
                  latestMatch.pre.mood,
                  latestMatch.post?.mood ?? null,
                )
              : EM_DASH}
          </div>
        </div>

        <div className="records-summary-card records-summary-card--stress">
          <div className="metric-card-header">
            <span className="metric-card-label">Estrés</span>
            <span className="metric-card-tag">Última partida</span>
          </div>
          <div
            className="records-summary-value"
            style={{ color: 'var(--records-orange)' }}
          >
            {latestMatch
              ? formatSelfReportChange(
                  latestMatch.pre.stress,
                  latestMatch.post?.stress ?? null,
                )
              : EM_DASH}
          </div>
        </div>
      </div>

      <h2 className="records-section-title">Historial de partidas</h2>
      <DataTable<MatchRecord>
        getRowKey={(m) => m.id}
        rows={matches}
        emptyMessage="Aún no has jugado ninguna partida con este perfil."
        onRowActivate={(m) => {
          setSelectedMatchId(m.id);
          setShowRoundsDetail(false);
        }}
        rowAriaLabel={(m) =>
          `Ver detalle de partida del ${formatMatchDate(m.startedAt)}`
        }
        columns={[
          {
            key: 'date',
            header: 'Fecha',
            render: (m) => formatMatchDate(m.startedAt),
          },
          {
            key: 'status',
            header: 'Estado',
            render: (m) =>
              m.status === 'completed' ? (
                <span className="status-completed">COMPLETADA</span>
              ) : (
                <span className="status-in-progress">EN CURSO</span>
              ),
          },
          {
            key: 'individual',
            header: 'Individual',
            render: (m) =>
              m.status === 'completed' ? m.metrics.individualScore : EM_DASH,
          },
          {
            key: 'group',
            header: 'Grupal',
            render: (m) =>
              m.status === 'completed'
                ? `${m.metrics.groupScore} / ${m.metrics.groupScoreMax}`
                : EM_DASH,
          },
          {
            key: 'coop',
            header: 'Cooperación',
            render: (m) =>
              m.status === 'completed'
                ? formatPercent(m.metrics.cooperationRate)
                : EM_DASH,
          },
          {
            key: 'betrayal',
            header: 'Tras una traición',
            render: (m) => {
              if (m.status !== 'completed') {
                return EM_DASH;
              }
              const total =
                m.metrics.betrayalResponses.cooperated +
                m.metrics.betrayalResponses.protected;
              if (total === 0) {
                return EM_DASH;
              }
              return `cooperó ${formatBetrayalResponse(m.metrics.betrayalResponses).value}`;
            },
          },
          {
            key: 'styles',
            header: 'Estilos',
            render: (m) =>
              m.status === 'completed'
                ? `${m.metrics.stylesIdentified} de 6`
                : EM_DASH,
          },
          {
            key: 'mood',
            header: 'Ánimo',
            render: (m) =>
              formatSelfReportChange(m.pre.mood, m.post?.mood ?? null),
          },
          {
            key: 'stress',
            header: 'Estrés',
            render: (m) =>
              formatSelfReportChange(m.pre.stress, m.post?.stress ?? null),
          },
        ]}
      />
    </ScreenLayout>
  );
}
