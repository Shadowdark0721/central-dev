import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { ForcedNickListDTO, GuildConfigDTO, WarnListDTO, BanVoteListDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { DiscordPicker } from "../components/DiscordPicker";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

type PageTab = "config" | "warnings" | "nicknames" | "ban-votes";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "config", label: "Configuracion" },
  { id: "ban-votes", label: "Voto ban" },
  { id: "warnings", label: "Advertencias" },
  { id: "nicknames", label: "Apodos forzados" },
];

export function ModeracionPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<PageTab>("config");

  return (
    <div className="app-stack">
      <header className="app-stack" style={{ gap: 4 }}>
        <p className="text-meta">Comunidad</p>
        <h1 className="text-h1">Moderacion</h1>
        <p className="text-body">
          Ban, kick, mute y warn con roles separados por accion, rate limits por
          minuto y advertencias con auto-acciones.
        </p>
      </header>
      <Tabs
        items={PAGE_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Secciones de moderacion"
      />
      <div>
        {tab === "config" && <ConfigTab guildId={guildId ?? ""} />}
        {tab === "ban-votes" && <BanVotesTab guildId={guildId ?? ""} />}
        {tab === "warnings" && <WarningsTab guildId={guildId ?? ""} />}
        {tab === "nicknames" && <ForcedNicksTab guildId={guildId ?? ""} />}
      </div>
    </div>
  );
}

function ConfigTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
      );
      setConfig(data);
    } catch (err) {
      toast.error(
        "No se pudo cargar la configuracion",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!config) {
    return <Spinner />;
  }

  const rateLimits = config.moderationRateLimits ?? {
    ban: 2,
    kick: 3,
    mute: 3,
    warn: 5,
  };

  const patchRateLimit = (key: keyof typeof rateLimits, value: string) => {
    const next = Number(value);
    if (!Number.isFinite(next) || next < 1) {
      return;
    }
    setConfig({
      ...config,
      moderationRateLimits: {
        ...rateLimits,
        [key]: next,
      },
    });
  };

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      setConfig(updated);
      toast.success("Configuracion guardada");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="General"
        subtitle="Activa el sistema, elige el canal de logs y si el bot avisa por DM al sancionado."
        actions={
          <Button variant="primary" onClick={save} loading={busy}>
            Guardar configuracion
          </Button>
        }
      >
        <div className="app-grid app-grid--2">
          <Field label="Sistema activado">
            <Button
              variant={config.moderationEnabled ? "primary" : "ghost"}
              onClick={() =>
                setConfig({
                  ...config,
                  moderationEnabled: !config.moderationEnabled,
                })
              }
              disabled={busy}
            >
              {config.moderationEnabled ? "Activado" : "Desactivado"}
            </Button>
          </Field>
          <Field label="DM al sancionado">
            <Button
              variant={config.moderationDmEnabled ? "primary" : "ghost"}
              onClick={() =>
                setConfig({
                  ...config,
                  moderationDmEnabled: !config.moderationDmEnabled,
                })
              }
              disabled={busy}
            >
              {config.moderationDmEnabled ? "Si" : "No"}
            </Button>
          </Field>
          <Field label="Canal de logs de moderacion">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.moderationLogChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, moderationLogChannelId: value || null })
              }
              placeholder="Elegir canal..."
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Roles por accion"
        subtitle="Cada accion exige su propio rol. Un staff puede tener varios."
      >
        <div className="app-grid app-grid--2">
          <Field label="Rol de ban">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.banRoleIds ?? []}
              onChange={(value) => setConfig({ ...config, banRoleIds: value })}
              placeholder="Elegir roles..."
            />
          </Field>
          <Field label="Rol de kick">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.kickRoleIds ?? []}
              onChange={(value) => setConfig({ ...config, kickRoleIds: value })}
              placeholder="Elegir roles..."
            />
          </Field>
          <Field label="Rol de mute">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.muteRoleIds ?? []}
              onChange={(value) => setConfig({ ...config, muteRoleIds: value })}
              placeholder="Elegir roles..."
            />
          </Field>
          <Field label="Rol de warn">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.warnRoleIds ?? []}
              onChange={(value) => setConfig({ ...config, warnRoleIds: value })}
              placeholder="Elegir roles..."
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Rate limits y auto-acciones"
        subtitle="Maximo de acciones por minuto y por staff. Los warnings pueden mutear o banear solos al llegar al umbral (vacio = off)."
      >
        <div className="app-grid app-grid--4">
          <Field label="Ban / min">
            <Input
              type="number"
              min={1}
              value={rateLimits.ban}
              onChange={(event) => patchRateLimit("ban", event.target.value)}
            />
          </Field>
          <Field label="Kick / min">
            <Input
              type="number"
              min={1}
              value={rateLimits.kick}
              onChange={(event) => patchRateLimit("kick", event.target.value)}
            />
          </Field>
          <Field label="Mute / min">
            <Input
              type="number"
              min={1}
              value={rateLimits.mute}
              onChange={(event) => patchRateLimit("mute", event.target.value)}
            />
          </Field>
          <Field label="Warn / min">
            <Input
              type="number"
              min={1}
              value={rateLimits.warn}
              onChange={(event) => patchRateLimit("warn", event.target.value)}
            />
          </Field>
          <Field label="Mute automatico al llegar a" hint="Advertencias activas. Vacio = off.">
            <Input
              type="number"
              min={1}
              value={config.warnAutoMuteAt ?? ""}
              onChange={(event) =>
                setConfig({
                  ...config,
                  warnAutoMuteAt: event.target.value
                    ? Number(event.target.value)
                    : null,
                })
              }
              placeholder="Sin auto-mute"
            />
          </Field>
          <Field label="Ban automatico al llegar a" hint="Advertencias activas. Vacio = off.">
            <Input
              type="number"
              min={1}
              value={config.warnAutoBanAt ?? ""}
              onChange={(event) =>
                setConfig({
                  ...config,
                  warnAutoBanAt: event.target.value
                    ? Number(event.target.value)
                    : null,
                })
              }
              placeholder="Sin auto-ban"
            />
          </Field>
        </div>
      </Card>
    </div>
  );
}

function BanVotesTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<GuildConfigDTO | null>(null);
  const [data, setData] = useState<BanVoteListDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reloadConfig = useCallback(async () => {
    try {
      const result = await api.get<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
      );
      setConfig(result);
    } catch (err) {
      toast.error(
        "No se pudo cargar la configuracion",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  const reloadVotes = useCallback(async () => {
    try {
      const result = await api.get<BanVoteListDTO>(
        `/api/guilds/${guildId}/ban-votes?status=ACTIVE`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar las votaciones",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reloadConfig();
    void reloadVotes();
  }, [reloadConfig, reloadVotes]);

  const saveConfig = async () => {
    if (!config) return;
    setBusy(true);
    try {
      const updated = await api.put<GuildConfigDTO>(
        `/api/guilds/${guildId}/config`,
        config,
      );
      setConfig(updated);
      toast.success("Configuracion guardada");
    } catch (err) {
      toast.error("No se pudo guardar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const cancelVote = async (banVoteId: string) => {
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/ban-votes/${banVoteId}`);
      await reloadVotes();
      toast.success("Votacion cancelada");
    } catch (err) {
      toast.error("No se pudo cancelar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  if (!config) {
    return <Spinner />;
  }

  return (
    <div className="app-stack">
      <Card
        title="Voto ban"
        subtitle="Activa el sistema, canal, umbral sugerido y roles juez."
        actions={
          <Button variant="primary" onClick={() => void saveConfig()} loading={busy}>
            Guardar
          </Button>
        }
      >
        <div className="app-grid app-grid--2">
          <Field label="Activado">
            <Button
              variant={config.banVoteEnabled ? "primary" : "ghost"}
              onClick={() =>
                setConfig({
                  ...config,
                  banVoteEnabled: !config.banVoteEnabled,
                })
              }
              disabled={busy}
            >
              {config.banVoteEnabled ? "Si" : "No"}
            </Button>
          </Field>
          <Field label="Votos por defecto">
            <Input
              type="number"
              min={1}
              max={500}
              value={config.banVoteDefaultThreshold ?? 5}
              onChange={(event) =>
                setConfig({
                  ...config,
                  banVoteDefaultThreshold: Number(event.target.value) || 5,
                })
              }
            />
          </Field>
          <Field label="Canal">
            <DiscordPicker
              guildId={guildId}
              kind="channel"
              channelTypes={["text", "news"]}
              value={config.banVoteChannelId ?? ""}
              onChange={(value) =>
                setConfig({ ...config, banVoteChannelId: value || null })
              }
              placeholder="Todos los canales"
            />
          </Field>
          <Field label="Jueces (roles)">
            <DiscordPicker
              guildId={guildId}
              kind="role"
              multiple
              value={config.banVoteJudgeRoleIds ?? []}
              onChange={(value) =>
                setConfig({ ...config, banVoteJudgeRoleIds: value })
              }
              placeholder="Roles con ban directo"
            />
          </Field>
          <Field label="Jueces (usuarios)">
            <DiscordPicker
              guildId={guildId}
              kind="member"
              multiple
              value={config.banVoteJudgeUserIds ?? []}
              onChange={(value) =>
                setConfig({ ...config, banVoteJudgeUserIds: value })
              }
              placeholder="Usuarios con ban directo"
              excludeBots
            />
          </Field>
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin votaciones activas"
          description="Usa /voto-ban iniciar en Discord para abrir una."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((vote) => (
            <Card key={vote.id} tight>
              <div
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12 }}
              >
                <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                  <DiscordUser
                    userId={vote.targetUserId}
                    name={vote.targetUserName}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {vote.forVotes}/{vote.requiredVotes} votos a favor
                    </p>
                    <p
                      className="text-body"
                      style={{ color: "var(--text-faint)", fontSize: 12 }}
                    >
                      {vote.reason ?? "Sin motivo"} · {vote.id}
                    </p>
                  </div>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void cancelVote(vote.id)}
                  disabled={busy}
                >
                  Cancelar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function WarningsTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [data, setData] = useState<WarnListDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    try {
      const result = await api.get<WarnListDTO>(
        `/api/guilds/${guildId}/warnings${query}`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar las advertencias",
        String((err as Error).message),
      );
    }
  }, [guildId, userId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const removeWarn = async (warnId: string) => {
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/warnings/${warnId}`);
      await reload();
      toast.success("Advertencia removida");
    } catch (err) {
      toast.error("No se pudo remover", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card title="Filtrar por usuario" subtitle="Deja el campo vacio para ver las ultimas 200.">
        <div className="app-row" style={{ gap: 12 }}>
          <Input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="ID de usuario de Discord"
            style={{ maxWidth: 320 }}
          />
          <Button variant="ghost" onClick={() => void reload()} loading={busy}>
            Buscar
          </Button>
        </div>
      </Card>
      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin advertencias"
          description="No hay advertencias con ese filtro."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((warn) => (
            <Card key={warn.id} tight>
              <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                <div className="app-row" style={{ gap: 12, minWidth: 0, flex: 1 }}>
                  <DiscordUser
                    userId={warn.userId}
                    name={warn.user?.username}
                    avatarHash={warn.user?.avatar}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {warn.reason}
                    </p>
                    <div
                      className="text-body"
                      style={{
                        color: "var(--text-faint)",
                        fontSize: 12,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <span>Por</span>
                      <DiscordUser
                        userId={warn.moderatorId}
                        name={warn.moderator?.username}
                        avatarHash={warn.moderator?.avatar}
                        size="sm"
                        monoId={false}
                      />
                      <span>{"·"}</span>
                      <span>{new Date(warn.createdAt).toLocaleString("es")}</span>
                    </div>
                  </div>
                </div>
                {warn.revokedAt ? (
                  <span className="chip">Removida</span>
                ) : (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void removeWarn(warn.id)}
                    disabled={busy}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function ForcedNicksTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [nickname, setNickname] = useState("");
  const [data, setData] = useState<ForcedNickListDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!guildId) return;
    try {
      const result = await api.get<ForcedNickListDTO>(
        `/api/guilds/${guildId}/forced-nicks`,
      );
      setData(result);
    } catch (err) {
      toast.error(
        "No se pudieron cargar los apodos forzados",
        String((err as Error).message),
      );
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const forceNick = async () => {
    if (!userId.trim() || !nickname.trim()) {
      toast.error("Completa usuario y apodo");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/api/guilds/${guildId}/forced-nicks`, {
        userId: userId.trim(),
        nickname: nickname.trim(),
      });
      setUserId("");
      setNickname("");
      await reload();
      toast.success("Apodo forzado");
    } catch (err) {
      toast.error("No se pudo forzar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const releaseNick = async (targetId: string) => {
    setBusy(true);
    try {
      await api.del(`/api/guilds/${guildId}/forced-nicks/${targetId}`);
      await reload();
      toast.success("Apodo liberado");
    } catch (err) {
      toast.error("No se pudo liberar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Forzar apodo"
        subtitle="El usuario no podra cambiarlo. Si se va y vuelve, se reaplica solo."
      >
        <div className="app-grid app-grid--2">
          <Field label="Usuario">
            <DiscordPicker
              guildId={guildId}
              kind="member"
              value={userId}
              onChange={setUserId}
              placeholder="Elegir miembro del servidor"
              excludeBots
            />
          </Field>
          <Field label="Apodo">
            <Input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder="Maximo 32 caracteres"
              maxLength={32}
            />
          </Field>
        </div>
        <div className="app-row" style={{ marginTop: 12 }}>
          <Button variant="primary" onClick={() => void forceNick()} loading={busy}>
            Forzar apodo
          </Button>
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin apodos forzados"
          description="Nadie tiene un apodo bloqueado en este servidor."
        />
      ) : (
        <div className="app-stack">
          {data.items.map((row) => (
            <Card key={row.id} tight>
              <div
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12 }}
              >
                <div
                  className="app-row"
                  style={{ gap: 12, minWidth: 0, flex: 1 }}
                >
                  <DiscordUser
                    userId={row.userId}
                    name={row.user?.username}
                    avatarHash={row.user?.avatar}
                    size="md"
                    monoId={false}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {row.nickname}
                    </p>
                    <p
                      className="text-body"
                      style={{ color: "var(--text-faint)", fontSize: 12 }}
                    >
                      Actualizado{" "}
                      {new Date(row.updatedAt).toLocaleString("es")}
                    </p>
                  </div>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => void releaseNick(row.userId)}
                  disabled={busy}
                >
                  Liberar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
