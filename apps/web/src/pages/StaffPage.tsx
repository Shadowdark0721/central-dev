import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { StaffProfileListDTO } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { DiscordUser } from "../components/DiscordUser";
import { EmptyState } from "../components/EmptyState";
import { Input } from "../components/Field";
import { ExportButtons } from "../components/ExportButtons";
import { useToast } from "../lib/toast";

function Stars({ average }: { average: number | null }) {
  if (average === null) return <span className="text-meta">Sin reseñas aun</span>;
  const full = Math.round(average);
  const empty = 5 - full;
  return (
    <span className="text-meta">
      {"★".repeat(full)}
      {"☆".repeat(Math.max(0, empty))} {average.toFixed(1)}/5
    </span>
  );
}

function Distribution({ distribution }: { distribution: Record<string, number> }) {
  const total = Object.values(distribution).reduce((sum, value) => sum + value, 0);
  if (total === 0) return null;
  return (
    <div className="app-stack" style={{ gap: 4 }}>
      {[5, 4, 3, 2, 1].map((rating) => {
        const count = distribution[String(rating)] ?? 0;
        const width = total > 0 ? (count / total) * 100 : 0;
        return (
          <div key={rating} className="app-row" style={{ gap: 8, alignItems: "center" }}>
            <span className="text-meta" style={{ width: 24 }}>
              {rating}★
            </span>
            <div
              style={{
                flex: 1,
                height: 6,
                borderRadius: 999,
                background: "var(--bg-elevated)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${width}%`,
                  height: "100%",
                  background: "var(--accent)",
                  borderRadius: 999,
                  transition: "width 0.3s ease",
                }}
              />
            </div>
            <span className="text-meta" style={{ width: 24, textAlign: "right" }}>
              {count}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function StaffPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const toast = useToast();
  const [data, setData] = useState<StaffProfileListDTO | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!guildId) return;
    api
      .get<StaffProfileListDTO>(`/api/guilds/${guildId}/staff`)
      .then(setData)
      .catch((err) =>
        toast.error(
          "No se pudieron cargar los perfiles",
          String((err as Error).message),
        ),
      );
  }, [guildId, toast]);

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Comunidad</p>
          <h1 className="text-h1">Staff</h1>
          <p className="text-body">
            Perfiles de quien atiende tickets, con promedio de las reseñas que
            deja cada usuario al cerrar su ticket.
          </p>
        </div>
        {guildId && <ExportButtons guildId={guildId} kind="staff" label="Reseñas" />}
      </header>
      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin datos de staff"
          description="Los perfiles aparecen cuando alguien atiende tickets y recibe reseñas."
        />
      ) : (
        <div className="app-stack">
          <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
            <span className="text-meta">{data.items.length} miembro(s) del staff</span>
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por nombre..."
              style={{ maxWidth: 260 }}
            />
          </div>
          <div className="app-grid app-grid--2">
          {data.items
            .filter((profile) => {
              const needle = query.trim().toLowerCase();
              if (!needle) return true;
              return (
                (profile.userName ?? "").toLowerCase().includes(needle) ||
                profile.staffId.includes(needle)
              );
            })
            .map((profile) => (
            <Card key={profile.staffId} tight>
              <div className="app-row" style={{ justifyContent: "space-between", gap: 12 }}>
                <DiscordUser
                  userId={profile.staffId}
                  name={profile.userName}
                  avatarUrl={profile.userAvatarUrl}
                  size="md"
                  monoId={false}
                />
                <Stars average={profile.average} />
              </div>
              <div className="app-row" style={{ gap: 12, marginTop: 12, flexWrap: "wrap" }}>
                {profile.badges.length > 0 &&
                  profile.badges.map((badge) => (
                    <span key={badge} className="chip">{badge}</span>
                  ))}
                <span className="chip">{profile.ticketsAttended} tickets</span>
                <span className="chip">{profile.reviewCount} reseñas</span>
                {profile.average !== null && profile.average >= 4.5 && (
                  <span className="chip chip--success">Top staff</span>
                )}
              </div>
              <div style={{ marginTop: 12 }}>
                <Distribution distribution={profile.distribution} />
              </div>
              {profile.recentReviews.length > 0 && (
                <div className="app-stack" style={{ gap: 6, marginTop: 12 }}>
                  {profile.recentReviews.slice(0, 5).map((review) => (
                    <div
                      key={review.id}
                      className="app-stack"
                      style={{ gap: 2, padding: 8, background: "var(--bg-elevated)", borderRadius: 8 }}
                    >
                      <span className="text-meta">
                        {review.ticketLabel ?? "Ticket"} ·{" "}
                        {"★".repeat(review.rating)}
                        {"☆".repeat(5 - review.rating)} ·{" "}
                        {new Date(review.createdAt).toLocaleDateString("es")}
                      </span>
                      {review.comment && (
                        <p className="text-body" style={{ fontSize: 13, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {review.comment}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
          </div>
        </div>
      )}
    </div>
  );
}
