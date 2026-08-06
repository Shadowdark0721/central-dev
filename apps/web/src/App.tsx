import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import type { SessionUserDTO } from "@central-dev/shared";
import { api } from "./lib/api-client";
import { LoginPage } from "./pages/LoginPage";
import { GuildsPage } from "./pages/GuildsPage";
import { DashboardLayout } from "./components/DashboardLayout";
import { HomePage } from "./pages/HomePage";
import { TicketsPage } from "./pages/TicketsPage";
import { TicketDetailPage } from "./pages/TicketDetailPage";
import { ConfigPage } from "./pages/ConfigPage";
import { TranscriptsPage } from "./pages/TranscriptsPage";
import { AutorolesPage } from "./pages/AutorolesPage";

export default function App() {
  const [user, setUser] = useState<SessionUserDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<SessionUserDTO>("/api/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-slate-400">
        Cargando...
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/"
        element={
          user ? <GuildsPage user={user} /> : <Navigate to="/login" replace />
        }
      />
      <Route
        path="/g/:guildId"
        element={
          user ? <DashboardLayout user={user} /> : <Navigate to="/login" replace />
        }
      >
        <Route index element={<HomePage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="tickets/:ticketId" element={<TicketDetailPage />} />
        <Route path="config" element={<ConfigPage />} />
        <Route path="transcripts" element={<TranscriptsPage />} />
        <Route path="autoroles" element={<AutorolesPage />} />
      </Route>
    </Routes>
  );
}
