import React, { useMemo, useState } from 'react';
import { isSameProfileName, validateProfileName } from '../../logic/index';
import type { UserProfile } from '../../shared/types';
import { Button, ConfirmDialog, ScreenLayout } from '../components';

export interface UserSelectScreenProps {
  users: UserProfile[];
  activeUserId: string | null;
  errorMessage: string | null;
  onSelectProfile: (userId: string) => Promise<void>;
  onCreateOrEnterProfile: (name: string) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProfile: (userId: string) => Promise<void>;
}

function formatLastActive(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Actividad reciente';
  }
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  const time = date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  if (isSameDay) {
    return `Hoy · ${time}`;
  }
  if (isYesterday) {
    return `Ayer · ${time}`;
  }
  const dayMonth = date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
  return `${dayMonth} · ${time}`;
}

function formatProfileMeta(user: UserProfile): string {
  const count = user.matchCount;
  if (count === 0) {
    return 'Sin partidas aún';
  }
  const datePart = formatLastActive(user.lastActiveAt);
  if (typeof count === 'number') {
    return `${datePart} · ${count} ${count === 1 ? 'partida' : 'partidas'}`;
  }
  return datePart;
}

export function UserSelectScreen({
  users,
  activeUserId,
  errorMessage,
  onSelectProfile,
  onCreateOrEnterProfile,
  onDeleteProfile,
}: UserSelectScreenProps): React.ReactElement {
  const [nameInput, setNameInput] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UserProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validation = useMemo(() => validateProfileName(nameInput), [nameInput]);
  const matchingUser = useMemo(() => {
    if (!validation.normalized) {
      return undefined;
    }
    return users.find((u) => isSameProfileName(u.name, validation.normalized));
  }, [users, validation.normalized]);

  const showLiveError =
    nameInput.trim().length > 0 && !validation.valid ? validation.error : null;
  const displayedError = submitError ?? showLiveError ?? errorMessage;
  const canSubmit = validation.valid && !submitting;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!validation.valid) {
      setSubmitError(validation.error ?? 'Escribe un nombre válido.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    const result = await onCreateOrEnterProfile(nameInput);
    setSubmitting(false);
    if (!result.ok && result.error) {
      setSubmitError(result.error);
    }
  };

  return (
    <ScreenLayout
      title="SELECCIÓN DE PERFIL"
      footerRight={
        <Button
          variant={matchingUser ? 'primary' : 'pink'}
          disabled={!canSubmit}
          onClick={() => void handleSubmit()}
        >
          {matchingUser ? 'Ingresar' : 'Crear perfil'}
        </Button>
      }
    >
      <div className="user-select-grid">
        <section className="panel-card" aria-labelledby="local-profiles-heading">
          <h2 id="local-profiles-heading" className="panel-title">
            Perfiles locales
          </h2>
          <div className="profile-list">
            {users.length === 0 ? (
              <p className="input-hint">
                No hay perfiles creados aún. Crea uno en el panel derecho.
              </p>
            ) : (
              users.map((user) => {
                const isActive = user.id === activeUserId;
                return (
                  <div
                    key={user.id}
                    className={`profile-item${isActive ? ' is-active' : ''}`}
                  >
                    <div className="profile-item-info">
                      <span className="profile-item-name">{user.name}</span>
                      <span className="profile-item-meta">
                        {formatProfileMeta(user)}
                      </span>
                    </div>
                    <div className="profile-item-actions">
                      <Button
                        variant="secondary"
                        compact
                        className="user-select-continue-btn"
                        onClick={() => void onSelectProfile(user.id)}
                      >
                        Continuar
                      </Button>
                      <button
                        type="button"
                        className="icon-trash-btn"
                        aria-label={`Eliminar perfil ${user.name}`}
                        onClick={() => setPendingDelete(user)}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="panel-card" aria-labelledby="create-profile-heading">
          <h2 id="create-profile-heading" className="panel-title">
            Ingresar o crear perfil
          </h2>
          <form onSubmit={(e) => void handleSubmit(e)}>
            <input
              type="text"
              className="text-input"
              aria-label="Nombre o código de estudiante"
              placeholder="Ej. Ana López"
              maxLength={32}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (submitError) {
                  setSubmitError(null);
                }
              }}
            />
          </form>
          <p className="input-hint">
            Letras, números, espacios, guion y punto.
          </p>
          {displayedError ? (
            <p className="input-error" role="alert">
              {displayedError}
            </p>
          ) : null}
        </section>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Eliminar perfil"
        message={
          pendingDelete
            ? `¿Eliminar el perfil «${pendingDelete.name}»? Se borrará todo su historial de partidas y sus ajustes de este equipo.`
            : ''
        }
        cancelLabel="Cancelar"
        confirmLabel="Eliminar perfil"
        confirmVariant="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const target = pendingDelete;
          setPendingDelete(null);
          if (target) {
            void onDeleteProfile(target.id);
          }
        }}
      />
    </ScreenLayout>
  );
}
