import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Tabs, type TabItem } from "../components/Tabs";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";

interface QuestRow {
  id: string;
  guildId: string;
  date: string;
  type: string;
  target: number;
  rewardCoins: number;
  rewardGems: number;
  createdAt: string;
  updatedAt: string;
  progress: number;
  claimed: boolean;
}

interface AchievementRow {
  id: string;
  guildId: string;
  key: string;
  name: string;
  description: string | null;
  emoji: string | null;
  rewardCoins: number;
  rewardGems: number;
  createdAt: string;
  unlocked: boolean;
  unlockedAt: string | null;
}

interface AchievementProfile {
  total: number;
  unlocked: number;
  achievements: AchievementRow[];
}

type PageTab = "misiones" | "logros";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "misiones", label: "Misiones de hoy" },
  { id: "logros", label: "Logros" },
];

const QUEST_TYPE_LABEL: Record<string, string> = {
  MESSAGES: "Enviar mensajes",
  GAMES_PLAYED: "Jugar partidas",
  GAMES_WON: "Ganar partidas",
  DAILY_CLAIM: "Reclamar el daily",
  WORK: "Trabajar",
};

export function QuestsPage() {
  const { guildId = "" } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [tab, setTab] = useState<PageTab>("misiones");
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [quests, setQuests] = useState<QuestRow[] | null>(null);
  const [profile, setProfile] = useState<AchievementProfile | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<SessionUserDTO>("/api/me")
      .then((session) => setOwnerId(session.sub))
      .catch(() => setOwnerId(null));
  }, []);

  const loadQuests = useCallback(async () => {
    if (!ownerId) {
      setQuests([]);
      return;
    }
    try {
      const data = await api.get<{ items: QuestRow[] }>(
        `/api/guilds/${guildId}/quests/today?userId=${encodeURIComponent(ownerId)}`,
      );
      setQuests(data.items);
    } catch {
      setQuests([]);
    }
  }, [guildId, ownerId]);

  const loadProfile = useCallback(async () => {
    if (!ownerId) {
      setProfile(null);
      return;
    }
    try {
      const data = await api.get<AchievementProfile>(
        `/api/guilds/${guildId}/achievements?userId=${encodeURIComponent(ownerId)}`,
      );
      setProfile(data);
    } catch {
      setProfile(null);
    }
  }, [guildId, ownerId]);

  useEffect(() => {
    if (tab === "misiones") void loadQuests();
    else void loadProfile();
  }, [tab, loadQuests, loadProfile]);

  const claim = async (questId: string) => {
    if (!ownerId) return;
    setClaimingId(questId);
    try {
      const result = await api.post<{ ok: boolean; message: string }>(
        `/api/guilds/${guildId}/quests/${questId}/claim`,
        { userId: ownerId },
      );
      toast.success(result.message);
      await loadQuests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo reclamar.");
    } finally {
      setClaimingId(null);
    }
  };

  const loading = ownerId === null && tab === "misiones";

  return (
    <div className="app-stack" style={{ gap: 20 }}>
      <Tabs
        items={PAGE_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Misiones y logros"
      />

      {tab === "misiones" &&
        (loading ? (
          <div style={{ display: "grid", placeItems: "center", minHeight: 240 }}>
            <Spinner />
          </div>
        ) : (
          <Card
            title="Misiones de hoy"
            subtitle="Las misiones se regeneran cada dia. Completalas y reclama la recompensa."
          >
            {quests === null || quests.length === 0 ? (
              <EmptyState
                title="Hoy no hay misiones"
                description="Volve manana: se generan tres nuevas por dia."
              />
            ) : (
              <div className="app-stack" style={{ gap: 10 }}>
                {quests.map((quest) => {
                  const done = quest.progress >= quest.target;
                  const percent = Math.min(100, Math.round((quest.progress / quest.target) * 100));
                  return (
                    <div key={quest.id} className="card-row">
                      <div className="app-stack" style={{ gap: 4, flex: 1, minWidth: 0 }}>
                        <div className="app-row" style={{ gap: 8 }}>
                          <span className="card-title" style={{ fontSize: 14 }}>
                            {QUEST_TYPE_LABEL[quest.type] ?? quest.type}
                          </span>
                          {quest.claimed && <span className="chip chip--success">Reclamada</span>}
                          {!quest.claimed && done && (
                            <span className="chip chip--accent">Completa</span>
                          )}
                        </div>
                        <div className="text-meta">
                          {quest.progress}/{quest.target} · +{quest.rewardCoins} monedas
                          {quest.rewardGems > 0 ? `, +${quest.rewardGems} gemas` : ""}
                        </div>
                        <div className="progress">
                          <div
                            className="progress__bar"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={done && !quest.claimed ? "primary" : "ghost"}
                        disabled={!done || quest.claimed}
                        loading={claimingId === quest.id}
                        onClick={() => void claim(quest.id)}
                      >
                        {quest.claimed ? "Reclamada" : done ? "Reclamar" : "Pendiente"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        ))}

      {tab === "logros" &&
        (profile === null ? (
          <div style={{ display: "grid", placeItems: "center", minHeight: 240 }}>
            <Spinner />
          </div>
        ) : (
          <Card
            title="Logros"
            subtitle={`${profile.unlocked}/${profile.total} desbloqueados. Se activan solos al cumplir cada hito.`}
          >
            <div
              className="grid"
              style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}
            >
              {profile.achievements.map((achievement) => (
                <div
                  key={achievement.id}
                  className={`card-row card-row--pad ${
                    achievement.unlocked ? "" : "card-row--muted"
                  }`}
                >
                  <div className="app-stack" style={{ gap: 4 }}>
                    <div className="app-row" style={{ gap: 8 }}>
                      <span className="card-title" style={{ fontSize: 14 }}>
                        {achievement.name}
                      </span>
                      <span
                        className={`chip ${achievement.unlocked ? "chip--success" : "chip"}`}
                      >
                        {achievement.unlocked ? "Desbloqueado" : "Bloqueado"}
                      </span>
                    </div>
                    <div className="text-meta">
                      {achievement.description ?? "Sin descripcion"}
                    </div>
                    {(achievement.rewardCoins > 0 || achievement.rewardGems > 0) && (
                      <div className="text-meta">
                        Recompensa: +{achievement.rewardCoins} monedas
                        {achievement.rewardGems > 0
                          ? `, +${achievement.rewardGems} gemas`
                          : ""}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
    </div>
  );
}
