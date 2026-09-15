import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";
import { api } from "./lib/api-client";
import { ToastProvider } from "./lib/toast";
import { Spinner } from "./components/Spinner";
import { LoginPage } from "./pages/LoginPage";
import { GuildsPage } from "./pages/GuildsPage";
import { DashboardLayout } from "./components/DashboardLayout";
import { HomePage } from "./pages/HomePage";
import { TicketsPage } from "./pages/TicketsPage";
import { TicketDetailPage } from "./pages/TicketDetailPage";
import { PublicTranscriptPage } from "./pages/PublicTranscriptPage";
import { ConfigPage } from "./pages/ConfigPage";
import { TranscriptsPage } from "./pages/TranscriptsPage";
import { AutorolesPage } from "./pages/AutorolesPage";
import { PostulacionesPage } from "./pages/PostulacionesPage";
import { SuggestionsPage } from "./pages/SuggestionsPage";
import { ModeracionPage } from "./pages/ModeracionPage";
import { StaffPage } from "./pages/StaffPage";
import { ActividadPage } from "./pages/ActividadPage";
import { AuditoriaPage } from "./pages/AuditoriaPage";
import { DeletedMessagesPage } from "./pages/DeletedMessagesPage";
import { EconomyPage } from "./pages/EconomyPage";
import { GiveawaysPage } from "./pages/GiveawaysPage";
import { QuestsPage } from "./pages/QuestsPage";
import { BackupsPage } from "./pages/BackupsPage";
import { LevelsPage } from "./pages/LevelsPage";
import { AutoModPage } from "./pages/AutoModPage";
import { TagsPage } from "./pages/TagsPage";
import { PollsPage } from "./pages/PollsPage";
import { AppealsPage } from "./pages/AppealsPage";
import { VoiceCountersPage } from "./pages/VoiceCountersPage";
import { BienvenidasPage } from "./pages/BienvenidasPage";
import { BoostPage } from "./pages/BoostPage";
import { DevPage } from "./pages/DevPage";
import { AccessPage } from "./pages/AccessPage";
import { TicketBlacklistPage } from "./pages/TicketBlacklistPage";
import { ReputacionPage } from "./pages/ReputacionPage";
import { PublicReputationPage } from "./pages/PublicReputationPage";
import { PublicReputationLogPage } from "./pages/PublicReputationLogPage";

const PREVIEW_USER: SessionUserDTO = {
  sub: "000000000000000000",
  username: "preview",
  avatar: null,
  guilds: [
    {
      id: "123456789012345678",
      name: "Servidor de Prueba",
      icon: null,
      botReady: true,
      botCanManage: true,
    },
  ],
};

function isPreview(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("preview");
}

export default function App() {
  const [user, setUser] = useState<SessionUserDTO | null>(
    isPreview() ? PREVIEW_USER : null,
  );
  const [loading, setLoading] = useState(!isPreview());

  useEffect(() => {
    if (isPreview()) return;
    api
      .get<SessionUserDTO>("/api/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div
        className="lg-shell"
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
        }}
      >
        <Spinner />
      </div>
    );
  }

  return (
    <ToastProvider>
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to="/" replace /> : <LoginPage />}
        />
        <Route path="/t/:ticketId" element={<PublicTranscriptPage />} />
        <Route path="/r" element={<PublicReputationLogPage />} />
        <Route path="/r/:userId" element={<PublicReputationPage />} />
        <Route
          path="/"
          element={user ? <GuildsPage user={user} /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/guilds"
          element={user ? <GuildsPage user={user} /> : <Navigate to="/login" replace />}
        />
        <Route
          path="/g/:guildId"
          element={user ? <DashboardLayout user={user} /> : <Navigate to="/login" replace />}
        >
          <Route index element={<HomePage />} />
          <Route path="tickets" element={<TicketsPage />} />
          <Route path="tickets/:ticketId" element={<TicketDetailPage />} />
          <Route path="config" element={<ConfigPage />} />
          <Route path="ticket-blacklist" element={<TicketBlacklistPage />} />
          <Route path="transcripts" element={<TranscriptsPage />} />
          <Route path="autoroles" element={<AutorolesPage />} />
          <Route path="postulaciones" element={<PostulacionesPage />} />
          <Route path="sugerencias" element={<SuggestionsPage />} />
          <Route path="moderacion" element={<ModeracionPage />} />
          <Route path="staff" element={<StaffPage />} />
          <Route path="reputacion" element={<ReputacionPage />} />
          <Route path="actividad" element={<ActividadPage />} />
          <Route path="auditoria" element={<AuditoriaPage />} />
          <Route path="deleted-messages" element={<DeletedMessagesPage />} />
          <Route path="economia" element={<EconomyPage />} />
          <Route path="giveaways" element={<GiveawaysPage />} />
          <Route path="misiones" element={<QuestsPage />} />
          <Route path="backups" element={<BackupsPage />} />
          <Route path="niveles" element={<LevelsPage />} />
          <Route path="automod" element={<AutoModPage />} />
          <Route path="tags" element={<TagsPage />} />
          <Route path="encuestas" element={<PollsPage />} />
          <Route path="apelaciones" element={<AppealsPage />} />
          <Route path="contadores" element={<VoiceCountersPage />} />
          <Route path="bienvenidas" element={<BienvenidasPage />} />
          <Route path="boost" element={<BoostPage />} />
          <Route path="dev" element={<DevPage />} />
          <Route path="acceso" element={<AccessPage />} />
        </Route>
      </Routes>
    </ToastProvider>
  );
}
