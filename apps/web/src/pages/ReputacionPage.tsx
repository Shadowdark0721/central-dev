import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import {
  REPUTATION_ENTRY_KINDS,
  REPUTATION_KIND_LABELS,
  REPUTATION_NO_DATA_TIER,
  REPUTATION_SEVERITIES,
  REPUTATION_SEVERITY_LABELS,
  REPUTATION_STATUS_LABELS,
  REPUTATION_TAG_PRESETS,
  REPUTATION_TIERS,
  type ReputationEntryDTO,
  type ReputationEntryListDTO,
  type ReputationLeaderboardDTO,
  type ReputationProfileDTO,
  type ReputationSettingsDTO,
  type VouchDTO,
  type VouchListDTO,
} from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input, TextArea } from "../components/Field";
import { Select } from "../components/Select";
import { Tabs } from "../components/Tabs";
import { Toggle } from "../components/Toggle";
import { Spinner } from "../components/Spinner";
import { EmptyState } from "../components/EmptyState";
import { DiscordPicker } from "../components/DiscordPicker";
import { DiscordUser } from "../components/DiscordUser";
import { useToast } from "../lib/toast";

type TabId = "consultar" | "registros" | "vouches" | "ranking" | "ajustes";

function tierColor(tier: string): string {
  const found =
    REPUTATION_TIERS.find((item) => item.key === tier) ?? REPUTATION_NO_DATA_TIER;
  return `#${found.color.toString(16).padStart(6, "0")}`;
}

function ScoreRing({ score, tier, label }: { score: number; tier: string; label: string }) {
  const color = tierColor(tier);
  return (
    <div className="app-row" style={{ gap: 16, alignItems: "center" }}>
      <div
        style={{
          width: 84,
          height: 84,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          border: `3px solid ${color}`,
          background: "rgba(255,255,255,0.04)",
          boxShadow: `0 0 24px ${color}44`,
        }}
      >
        <span style={{ fontSize: 26, fontWeight: 700 }}>{score}</span>
        <span className="text-meta" style={{ fontSize: 10 }}>
          /100
        </span>
      </div>
      <div className="app-stack" style={{ gap: 4 }}>
        <span className="chip" style={{ borderColor: color, color }}>
          {label}
        </span>
        <span className="text-body" style={{ fontSize: 12 }}>
          Puntaje calculado con registros activos, vouches y reseñas de tickets.
        </span>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
      <span className="text-body" style={{ fontSize: 12 }}>
        {label}
      </span>
      <span style={{ fontSize: 13, fontWeight: 600 }}>{value}</span>
    </div>
  );
}

export function ReputacionPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("consultar");
  const [search, setSearch] = useState("");
  const [lookup, setLookup] = useState<
    Array<{ id: string; username: string | null; avatar: string | null }>
  >([]);
  const [targetId, setTargetId] = useState("");
  const [profile, setProfile] = useState<ReputationProfileDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const [entries, setEntries] = useState<ReputationEntryListDTO | null>(null);
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [kindFilter, setKindFilter] = useState("");
  const [entriesQuery, setEntriesQuery] = useState("");
  const [network, setNetwork] = useState(false);

  const [newEntry, setNewEntry] = useState({
    userId: "",
    kind: "BLACKLIST",
    severity: "MEDIUM",
    reason: "",
    publicSummary: "",
    internalNote: "",
    tags: "",
    evidenceUrl: "",
  });

  const [vouches, setVouches] = useState<VouchListDTO | null>(null);
  const [newVouch, setNewVouch] = useState({
    toUserId: "",
    rating: "5",
    comment: "",
    ticketId: "",
  });

  const [board, setBoard] = useState<ReputationLeaderboardDTO | null>(null);
  const [settings, setSettings] = useState<ReputationSettingsDTO | null>(null);

  const loadSettings = useCallback(async () => {
    if (!guildId) return;
    try {
      setSettings(
        await api.get<ReputationSettingsDTO>(
          `/api/guilds/${guildId}/reputation/settings`,
        ),
      );
    } catch (err) {
      toast.error("No se pudo cargar la configuracion", String((err as Error).message));
    }
  }, [guildId, toast]);

  const loadEntries = useCallback(async () => {
    if (!guildId) return;
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set("status", statusFilter);
      if (kindFilter) params.set("kind", kindFilter);
      if (entriesQuery.trim()) params.set("q", entriesQuery.trim());
      if (network) params.set("network", "true");
      setEntries(
        await api.get<ReputationEntryListDTO>(
          `/api/guilds/${guildId}/reputation/entries?${params.toString()}`,
        ),
      );
    } catch (err) {
      toast.error("No se pudieron cargar los registros", String((err as Error).message));
    }
  }, [guildId, statusFilter, kindFilter, entriesQuery, network, toast]);

  const loadVouches = useCallback(async () => {
    if (!guildId) return;
    try {
      const params = new URLSearchParams();
      if (network) params.set("network", "true");
      setVouches(
        await api.get<VouchListDTO>(
          `/api/guilds/${guildId}/reputation/vouches?${params.toString()}`,
        ),
      );
    } catch (err) {
      toast.error("No se pudieron cargar los vouches", String((err as Error).message));
    }
  }, [guildId, network, toast]);

  const loadBoard = useCallback(async () => {
    if (!guildId) return;
    try {
      setBoard(
        await api.get<ReputationLeaderboardDTO>(
          `/api/guilds/${guildId}/reputation/leaderboard?network=${network ? "true" : "false"}`,
        ),
      );
    } catch (err) {
      toast.error("No se pudo cargar el ranking", String((err as Error).message));
    }
  }, [guildId, network, toast]);

  const loadProfile = useCallback(
    async (userId: string) => {
      if (!guildId || !/^\d{17,20}$/.test(userId)) {
        if (userId) toast.error("Usuario invalido", "Usa el ID de Discord o elige del buscador.");
        return;
      }
      setBusy(true);
      try {
        const result = await api.get<ReputationProfileDTO>(
          `/api/guilds/${guildId}/reputation/profile/${userId}`,
        );
        setProfile(result);
        setTargetId(userId);
      } catch (err) {
        toast.error("No se pudo cargar el perfil", String((err as Error).message));
      } finally {
        setBusy(false);
      }
    },
    [guildId, toast],
  );

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (tab === "registros") void loadEntries();
    if (tab === "vouches") void loadVouches();
    if (tab === "ranking") void loadBoard();
  }, [tab, loadEntries, loadVouches, loadBoard]);

  const runLookup = async () => {
    if (!guildId || search.trim().length < 2) return;
    try {
      const result = await api.get<{
        items: Array<{ id: string; username: string | null; avatar: string | null }>;
      }>(
        `/api/guilds/${guildId}/reputation/lookup?q=${encodeURIComponent(search.trim())}`,
      );
      setLookup(result.items);
    } catch (err) {
      toast.error("No se pudo buscar", String((err as Error).message));
    }
  };

  const saveEntry = async () => {
    if (!guildId) return;
    if (!/^\d{17,20}$/.test(newEntry.userId)) {
      toast.error("Elige un usuario valido");
      return;
    }
    if (newEntry.reason.trim().length < 3) {
      toast.error("El motivo es obligatorio");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/reputation/entries`, {
        userId: newEntry.userId,
        kind: newEntry.kind,
        severity: newEntry.severity,
        reason: newEntry.reason.trim(),
        publicSummary: newEntry.publicSummary.trim() || null,
        internalNote: newEntry.internalNote.trim() || null,
        tags: newEntry.tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        evidence: newEntry.evidenceUrl.trim()
          ? [{ kind: "LINK", url: newEntry.evidenceUrl.trim(), label: "Evidencia" }]
          : [],
      });
      setNewEntry({
        userId: "",
        kind: "BLACKLIST",
        severity: "MEDIUM",
        reason: "",
        publicSummary: "",
        internalNote: "",
        tags: "",
        evidenceUrl: "",
      });
      toast.success("Registro guardado");
      await loadEntries();
      if (targetId === newEntry.userId) await loadProfile(newEntry.userId);
    } catch (err) {
      toast.error("No se pudo guardar el registro", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const revokeEntry = async (entryId: string) => {
    if (!guildId) return;
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/reputation/entries/${entryId}/revoke`);
      toast.success("Registro revocado");
      await loadEntries();
      if (targetId) await loadProfile(targetId);
    } catch (err) {
      toast.error("No se pudo revocar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const deleteEntry = async (entryId: string) => {
    if (!guildId) return;
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/reputation/entries/${entryId}`);
      toast.success("Registro eliminado");
      await loadEntries();
      if (targetId) await loadProfile(targetId);
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const addEvidence = async (entryId: string) => {
    if (!guildId) return;
    const url = window.prompt("URL de la evidencia");
    if (!url) return;
    try {
      await api.post(
        `/api/guilds/${guildId}/reputation/entries/${entryId}/evidence`,
        { kind: "LINK", url: url.trim(), label: "Evidencia" },
      );
      toast.success("Evidencia agregada");
      await loadEntries();
      if (targetId) await loadProfile(targetId);
    } catch (err) {
      toast.error("No se pudo agregar", String((err as Error).message));
    }
  };

  const saveVouch = async () => {
    if (!guildId) return;
    if (!/^\d{17,20}$/.test(newVouch.toUserId)) {
      toast.error("Elige el usuario a recomendar");
      return;
    }
    setBusy(true);
    try {
      const created = await api.post<VouchDTO>(
        `/api/guilds/${guildId}/reputation/vouches`,
        {
          toUserId: newVouch.toUserId,
          rating: Number(newVouch.rating),
          comment: newVouch.comment.trim() || null,
          ticketId: newVouch.ticketId.trim() || null,
        },
      );
      setNewVouch({ toUserId: "", rating: "5", comment: "", ticketId: "" });
      toast.success(
        created.verified
          ? "Vouch verificado con un ticket cerrado"
          : "Vouch guardado sin prueba, no suma al puntaje",
      );
      await loadVouches();
    } catch (err) {
      toast.error("No se pudo guardar el vouch", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const revokeVouch = async (vouchId: string) => {
    if (!guildId) return;
    try {
      await api.post(`/api/guilds/${guildId}/reputation/vouches/${vouchId}/revoke`);
      toast.success("Vouch revocado");
      await loadVouches();
    } catch (err) {
      toast.error("No se pudo revocar", String((err as Error).message));
    }
  };

  const deleteVouch = async (vouchId: string) => {
    if (!guildId) return;
    try {
      await api.del(`/api/guilds/${guildId}/reputation/vouches/${vouchId}`);
      toast.success("Vouch eliminado");
      await loadVouches();
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    }
  };

  const saveSettings = async () => {
    if (!guildId || !settings) return;
    setBusy(true);
    try {
      const saved = await api.put<ReputationSettingsDTO>(
        `/api/guilds/${guildId}/reputation/settings`,
        {
          enabled: settings.enabled,
          networkEnabled: settings.networkEnabled,
          alertOnTicket: settings.alertOnTicket,
          logChannelId: settings.logChannelId,
          roleIds: settings.roleIds,
          reviewRoleIds: settings.reviewRoleIds,
        },
      );
      setSettings(saved);
      toast.success("Configuracion guardada");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const tabItems = useMemo(
    () => [
      { id: "consultar" as const, label: "Consultar" },
      { id: "registros" as const, label: "Registros" },
      { id: "vouches" as const, label: "Vouches" },
      { id: "ranking" as const, label: "Ranking" },
      { id: "ajustes" as const, label: "Ajustes" },
    ],
    [],
  );

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Comunidad</p>
        <h1 className="text-h1">Reputacion y blacklist</h1>
        <p className="text-body">
          Consulta el historial de cualquier usuario, registra blacklist, vigilancia o estafa
          con evidencia y reparte vouches. Con la red activada, los registros se comparten
          con los servidores que tambien la activaron.
        </p>
      </header>

      <Tabs items={tabItems} value={tab} onChange={setTab} ariaLabel="Secciones de reputacion" />

      {tab === "consultar" && (
        <div className="app-stack">
          <Card title="Buscar usuario" subtitle="Por nombre del servidor o ID de Discord.">
            <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nombre o ID de Discord"
                style={{ minWidth: 260, flex: 1 }}
              />
              <Button variant="primary" onClick={() => void runLookup()}>
                Buscar
              </Button>
              <Button
                variant="ghost"
                onClick={() => void loadProfile(search.trim())}
                disabled={busy}
              >
                Consultar ID
              </Button>
            </div>
            {lookup.length > 0 && (
              <div className="app-stack" style={{ marginTop: 12, gap: 8 }}>
                {lookup.map((item) => (
                  <div
                    key={item.id}
                    className="app-row"
                    style={{ justifyContent: "space-between", gap: 12 }}
                  >
                    <DiscordUser userId={item.id} name={item.username} avatarHash={item.avatar} />
                    <Button size="sm" onClick={() => void loadProfile(item.id)}>
                      Ver perfil
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {busy && !profile ? <Spinner /> : null}

          {profile ? (
            <>
              <Card title="Perfil de reputacion">
                <div className="app-stack" style={{ gap: 16 }}>
                  <div
                    className="app-row"
                    style={{ justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}
                  >
                    <DiscordUser
                      userId={profile.userId}
                      name={profile.user?.username}
                      avatarHash={profile.user?.avatar}
                      size="md"
                    />
                    <ScoreRing
                      score={profile.score}
                      tier={profile.tier}
                      label={profile.tierLabel}
                    />
                  </div>
                  <div className="app-grid app-grid--2" style={{ gap: 12 }}>
                    <div className="app-stack" style={{ gap: 6 }}>
                      <SummaryRow label="Blacklist activas" value={String(profile.counts.blacklist)} />
                      <SummaryRow label="En vigilancia" value={String(profile.counts.watchlist)} />
                      <SummaryRow label="Estafas" value={String(profile.counts.scam)} />
                      <SummaryRow label="Revocados" value={String(profile.counts.revoked)} />
                      <SummaryRow label="Pendientes" value={String(profile.counts.pending)} />
                    </div>
                    <div className="app-stack" style={{ gap: 6 }}>
                      <SummaryRow
                        label="Vouches"
                        value={`${profile.vouchSummary.total} (prom ${profile.vouchSummary.average ?? "-"}) · ${profile.verifiedVouches} con prueba`}
                      />
                      <SummaryRow
                        label="Reseñas de tickets"
                        value={`${profile.reviewSummary.total} (prom ${profile.reviewSummary.average ?? "-"})`}
                      />
                      <SummaryRow
                        label="Advertencias"
                        value={`${profile.sanctions.warnings} (${profile.sanctions.activeWarnings} activas)`}
                      />
                      <SummaryRow
                        label="Tickets"
                        value={`${profile.sanctions.ticketsOpened} abiertos / ${profile.sanctions.ticketsAttended} atendidos`}
                      />
                      <SummaryRow
                        label="Alcance"
                        value={profile.scope === "network" ? "Red compartida" : "Solo este servidor"}
                      />
                    </div>
                  </div>
                  {profile.communities.length > 0 && (
                    <p className="text-body" style={{ fontSize: 12 }}>
                      Comunidades con historial:{" "}
                      {profile.communities.map((row) => row.name ?? row.id).join(", ")}
                    </p>
                  )}
                  <div className="app-row" style={{ gap: 8 }}>
                    <a
                      className="btn btn--ghost btn--sm"
                      href={`/r/${profile.userId}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Ver pagina publica
                    </a>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(`${window.location.origin}/r/${profile.userId}`)
                          .then(() => toast.success("Enlace copiado"))
                          .catch(() => undefined)
                      }
                    >
                      Copiar enlace
                    </Button>
                  </div>
                </div>
              </Card>

              <Card title={`Registros (${profile.entries.length})`}>
                {profile.entries.length === 0 ? (
                  <EmptyState title="Sin registros" description="Este usuario no tiene blacklist ni vigilancia." />
                ) : (
                  <div className="app-stack" style={{ gap: 10 }}>
                    {profile.entries.map((entry) => (
                      <EntryRow key={entry.id} entry={entry} />
                    ))}
                  </div>
                )}
              </Card>

              <Card title={`Vouches (${profile.vouches.length})`}>
                {profile.vouches.length === 0 ? (
                  <EmptyState title="Sin vouches" description="Nadie lo ha recomendado todavia." />
                ) : (
                  <div className="app-stack" style={{ gap: 10 }}>
                    {profile.vouches.map((vouch) => (
                      <VouchRow key={vouch.id} vouch={vouch} />
                    ))}
                  </div>
                )}
              </Card>
            </>
          ) : (
            <EmptyState
              title="Consulta un usuario"
              description="Busca por nombre o pega un ID de Discord para ver su historial completo."
            />
          )}
        </div>
      )}

      {tab === "registros" && (
        <div className="app-stack">
          <Card title="Nuevo registro">
            <div className="app-grid app-grid--2" style={{ gap: 12 }}>
              <Field label="Usuario" required>
                <DiscordPicker
                  guildId={guildId ?? ""}
                  kind="member"
                  value={newEntry.userId}
                  onChange={(value) => setNewEntry((prev) => ({ ...prev, userId: value }))}
                  placeholder="Elegir miembro"
                  excludeBots
                />
              </Field>
              <Field label="Tipo">
                <Select
                  value={newEntry.kind}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, kind: event.target.value }))
                  }
                >
                  {REPUTATION_ENTRY_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {REPUTATION_KIND_LABELS[kind]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Severidad">
                <Select
                  value={newEntry.severity}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, severity: event.target.value }))
                  }
                >
                  {REPUTATION_SEVERITIES.map((severity) => (
                    <option key={severity} value={severity}>
                      {REPUTATION_SEVERITY_LABELS[severity]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Etiquetas" hint="Separadas por coma. Sugeridas: no-pago, estafa, abuso.">
                <Input
                  value={newEntry.tags}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, tags: event.target.value }))
                  }
                  placeholder={REPUTATION_TAG_PRESETS.slice(0, 3).join(", ")}
                />
              </Field>
            </div>
            <div className="app-stack" style={{ gap: 12, marginTop: 12 }}>
              <Field label="Motivo interno" required hint="Solo visible en el dashboard.">
                <TextArea
                  value={newEntry.reason}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, reason: event.target.value }))
                  }
                  rows={3}
                  maxLength={1000}
                  placeholder="Detalle del incidente, acuerdos y fechas."
                />
              </Field>
              <Field label="Resumen publico" hint="Se muestra en la pagina publica. Si lo dejas vacio se usa el motivo.">
                <TextArea
                  value={newEntry.publicSummary}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, publicSummary: event.target.value }))
                  }
                  rows={2}
                  maxLength={1000}
                />
              </Field>
              <Field label="Nota interna">
                <TextArea
                  value={newEntry.internalNote}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, internalNote: event.target.value }))
                  }
                  rows={2}
                  maxLength={2000}
                />
              </Field>
              <Field label="Evidencia (link)">
                <Input
                  value={newEntry.evidenceUrl}
                  onChange={(event) =>
                    setNewEntry((prev) => ({ ...prev, evidenceUrl: event.target.value }))
                  }
                  placeholder="https://... captura, video o transcript"
                />
              </Field>
              <div className="app-row">
                <Button variant="primary" onClick={() => void saveEntry()} loading={busy}>
                  Guardar registro
                </Button>
              </div>
            </div>
          </Card>

          <Card
            title="Registros"
            actions={
              <Toggle
                checked={network}
                onChange={setNetwork}
                label="Incluir red"
                hint="Muestra los registros de los servidores con la red activada."
              />
            }
          >
            <div className="app-row" style={{ gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">Todos los estados</option>
                <option value="ACTIVE">Activos</option>
                <option value="PENDING">En revision</option>
                <option value="REVOKED">Revocados</option>
              </Select>
              <Select value={kindFilter} onChange={(event) => setKindFilter(event.target.value)}>
                <option value="">Todos los tipos</option>
                {REPUTATION_ENTRY_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {REPUTATION_KIND_LABELS[kind]}
                  </option>
                ))}
              </Select>
              <Input
                value={entriesQuery}
                onChange={(event) => setEntriesQuery(event.target.value)}
                placeholder="Filtrar por ID o texto"
                style={{ flex: 1, minWidth: 200 }}
              />
              <Button onClick={() => void loadEntries()}>Aplicar</Button>
            </div>
            {!entries ? (
              <Spinner />
            ) : entries.items.length === 0 ? (
              <EmptyState title="Sin registros" description="No hay registros con esos filtros." />
            ) : (
              <div className="app-stack" style={{ gap: 10 }}>
                {entries.items.map((entry) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    actions={
                      <>
                        <Button size="sm" variant="ghost" onClick={() => void addEvidence(entry.id)}>
                          Evidencia
                        </Button>
                        {entry.status !== "REVOKED" && (
                          <Button size="sm" onClick={() => void revokeEntry(entry.id)}>
                            Revocar
                          </Button>
                        )}
                        <Button size="sm" variant="danger" onClick={() => void deleteEntry(entry.id)}>
                          Eliminar
                        </Button>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "vouches" && (
        <div className="app-stack">
          <Card title="Nuevo vouch" subtitle="Recomendacion publica sobre un usuario.">
            <div className="app-grid app-grid--2" style={{ gap: 12 }}>
              <Field label="Usuario" required>
                <DiscordPicker
                  guildId={guildId ?? ""}
                  kind="member"
                  value={newVouch.toUserId}
                  onChange={(value) => setNewVouch((prev) => ({ ...prev, toUserId: value }))}
                  placeholder="Elegir miembro"
                  excludeBots
                />
              </Field>
              <Field label="Estrellas">
                <Select
                  value={newVouch.rating}
                  onChange={(event) =>
                    setNewVouch((prev) => ({ ...prev, rating: event.target.value }))
                  }
                >
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={String(value)}>
                      {value}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="app-stack" style={{ gap: 12, marginTop: 12 }}>
              <Field label="Comentario">
                <TextArea
                  value={newVouch.comment}
                  onChange={(event) =>
                    setNewVouch((prev) => ({ ...prev, comment: event.target.value }))
                  }
                  rows={2}
                  maxLength={1000}
                />
              </Field>
              <Field
                label="Ticket de prueba"
                hint="Solo un ticket cerrado donde participe el usuario verifica el vouch y suma al puntaje."
              >
                <Input
                  value={newVouch.ticketId}
                  onChange={(event) =>
                    setNewVouch((prev) => ({ ...prev, ticketId: event.target.value }))
                  }
                  placeholder="ID del ticket cerrado"
                  maxLength={40}
                />
              </Field>
              <div className="app-row">
                <Button variant="primary" onClick={() => void saveVouch()} loading={busy}>
                  Guardar vouch
                </Button>
              </div>
            </div>
          </Card>

          <Card
            title="Vouches"
            actions={
              <Toggle checked={network} onChange={setNetwork} label="Incluir red" />
            }
          >
            {!vouches ? (
              <Spinner />
            ) : vouches.items.length === 0 ? (
              <EmptyState title="Sin vouches" description="Todavia nadie dejo un vouch." />
            ) : (
              <div className="app-stack" style={{ gap: 10 }}>
                {vouches.items.map((vouch) => (
                  <VouchRow
                    key={vouch.id}
                    vouch={vouch}
                    actions={
                      <>
                        {!vouch.revokedAt && (
                          <Button size="sm" onClick={() => void revokeVouch(vouch.id)}>
                            Revocar
                          </Button>
                        )}
                        <Button size="sm" variant="danger" onClick={() => void deleteVouch(vouch.id)}>
                          Eliminar
                        </Button>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "ranking" && (
        <Card
          title="Ranking por vouches"
          actions={<Toggle checked={network} onChange={setNetwork} label="Incluir red" />}
        >
          {!board ? (
            <Spinner />
          ) : board.items.length === 0 ? (
            <EmptyState title="Sin datos" description="Nadie tiene vouches todavia." />
          ) : (
            <div className="app-stack" style={{ gap: 8 }}>
              {board.items.map((row) => (
                <div
                  key={row.userId}
                  className="app-row"
                  style={{ justifyContent: "space-between", gap: 12 }}
                >
                  <div className="app-row" style={{ gap: 12, minWidth: 0 }}>
                    <span className="text-mono" style={{ width: 28, opacity: 0.7 }}>
                      {row.rank}
                    </span>
                    <DiscordUser
                      userId={row.userId}
                      name={row.userName}
                      avatarUrl={row.userAvatarUrl}
                    />
                  </div>
                  <div className="app-row" style={{ gap: 12 }}>
                    <span className="chip">{row.vouchCount} vouches verificados</span>
                    <span className="chip">{row.average ?? "-"} prom</span>
                    <span className="chip" style={{ color: tierColor(row.tier) }}>
                      {row.score}/100
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "ajustes" && (
        <Card title="Ajustes de reputacion">
          {!settings ? (
            <Spinner />
          ) : (
            <div className="app-stack" style={{ gap: 16 }}>
              <Toggle
                checked={settings.enabled}
                onChange={(checked) => setSettings({ ...settings, enabled: checked })}
                label="Activar reputacion"
                hint="Habilita /reputacion y los avisos automaticos."
              />
              <Toggle
                checked={settings.networkEnabled}
                onChange={(checked) => setSettings({ ...settings, networkEnabled: checked })}
                label="Compartir en la red"
                hint="Los registros activos se comparten con otros servidores que tambien activaron la red."
              />
              <Toggle
                checked={settings.alertOnTicket}
                onChange={(checked) => setSettings({ ...settings, alertOnTicket: checked })}
                label="Avisar al abrir ticket"
                hint="Si quien abre el ticket tiene historial activo, se publica una tarjeta en el canal."
              />
              <Field label="Canal de registros" hint="Aqui se anuncian los registros nuevos.">
                <DiscordPicker
                  guildId={guildId ?? ""}
                  kind="channel"
                  value={settings.logChannelId ?? ""}
                  onChange={(value) =>
                    setSettings({ ...settings, logChannelId: value || null })
                  }
                  placeholder="Elegir canal"
                  channelTypes={["text"]}
                />
              </Field>
              <Field label="Roles que registran" hint="Pueden crear registros y evidencia.">
                <DiscordPicker
                  guildId={guildId ?? ""}
                  kind="role"
                  multiple
                  value={settings.roleIds}
                  onChange={(value) => setSettings({ ...settings, roleIds: value })}
                  placeholder="Anadir rol"
                />
              </Field>
              <Field label="Roles que revisan" hint="Pueden revocar registros y vouches.">
                <DiscordPicker
                  guildId={guildId ?? ""}
                  kind="role"
                  multiple
                  value={settings.reviewRoleIds}
                  onChange={(value) => setSettings({ ...settings, reviewRoleIds: value })}
                  placeholder="Anadir rol"
                />
              </Field>
              <div className="app-row">
                <Button variant="primary" onClick={() => void saveSettings()} loading={busy}>
                  Guardar ajustes
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function EntryRow({
  entry,
  actions,
}: {
  entry: ReputationEntryDTO;
  actions?: ReactNode;
}) {
  return (
    <div className="card card--tight" style={{ display: "block" }}>
      <div className="app-row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="app-row" style={{ gap: 12, minWidth: 0 }}>
          <DiscordUser userId={entry.userId} />
          <div className="app-stack" style={{ gap: 2, minWidth: 0 }}>
            <span className="chip" style={{ alignSelf: "flex-start" }}>
              {REPUTATION_KIND_LABELS[entry.kind]} · {REPUTATION_SEVERITY_LABELS[entry.severity]} ·{" "}
              {REPUTATION_STATUS_LABELS[entry.status]}
            </span>
            <span style={{ fontSize: 13 }}>{entry.reason}</span>
            {entry.publicSummary && (
              <span className="text-body" style={{ fontSize: 12 }}>
                Publico: {entry.publicSummary}
              </span>
            )}
            <span className="text-body" style={{ fontSize: 11, opacity: 0.7 }}>
              {entry.guildName ?? entry.guildId}
              {entry.addedBy?.username ? ` · por ${entry.addedBy.username}` : ""}
              {entry.expiresAt
                ? ` · expira ${new Date(entry.expiresAt).toLocaleDateString("es")}`
                : ""}
            </span>
            {entry.tags.length > 0 && (
              <span className="app-row" style={{ gap: 6, flexWrap: "wrap" }}>
                {entry.tags.map((tag) => (
                  <span key={tag} className="chip" style={{ fontSize: 11 }}>
                    {tag}
                  </span>
                ))}
              </span>
            )}
            {entry.evidence.length > 0 && (
              <span className="app-stack" style={{ gap: 4 }}>
                {entry.evidence.map((item) =>
                  item.url ? (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-body"
                      style={{ fontSize: 12, color: "var(--accent)" }}
                    >
                      {item.label ?? item.url}
                    </a>
                  ) : (
                    <span key={item.id} className="text-body" style={{ fontSize: 12 }}>
                      {item.content ?? "-"}
                    </span>
                  ),
                )}
              </span>
            )}
          </div>
        </div>
        {actions && <div className="app-row" style={{ gap: 8 }}>{actions}</div>}
      </div>
    </div>
  );
}

function VouchRow({ vouch, actions }: { vouch: VouchDTO; actions?: ReactNode }) {
  return (
    <div className="card card--tight" style={{ display: "block" }}>
      <div className="app-row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="app-row" style={{ gap: 12, minWidth: 0 }}>
          <DiscordUser userId={vouch.toUserId} />
          <div className="app-stack" style={{ gap: 2, minWidth: 0 }}>
            <span className="chip" style={{ alignSelf: "flex-start" }}>
              {vouch.rating}/5{vouch.revokedAt ? " · revocado" : ""} · {vouch.source}
              {vouch.verified ? " · verificado" : " · sin prueba"}
            </span>
            {vouch.comment && <span style={{ fontSize: 13 }}>{vouch.comment}</span>}
            <span className="text-body" style={{ fontSize: 11, opacity: 0.7 }}>
              de {vouch.fromUser?.username ?? vouch.fromUserId} en {vouch.guildName ?? vouch.guildId}
            </span>
          </div>
        </div>
        {actions && <div className="app-row" style={{ gap: 8 }}>{actions}</div>}
      </div>
    </div>
  );
}
