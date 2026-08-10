import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api-client";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Spinner } from "../components/Spinner";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

interface DevLogEntry {
  level: number;
  time: number;
  msg: string;
  pkg: string;
  event?: boolean;
}

interface DevHealth {
  enabled: boolean;
  uptime: number;
  memory: { rss: number; heapTotal: number; heapUsed: number };
  node: string;
  pid: number;
  bot: { uptime: number | null; guilds: number | null } | null;
}

const LEVELS = [
  { value: "all", label: "Todos los niveles", min: 0 },
  { value: "30", label: "Info y superior", min: 30 },
  { value: "40", label: "Warn y superior", min: 40 },
  { value: "50", label: "Errores", min: 50 },
] as const;

const PKGS = [
  { value: "all", label: "Todos los paquetes" },
  { value: "bot", label: "Bot" },
  { value: "api", label: "API" },
  { value: "sim", label: "Simulacion" },
] as const;

const AREAS = [
  { value: "all", label: "Todo" },
  { value: "tickets", label: "Tickets" },
  { value: "autoroles", label: "Autoroles" },
  { value: "postulaciones", label: "Postulaciones" },
  { value: "economia", label: "Economia" },
  { value: "minijuegos", label: "Minijuegos" },
] as const;

const MAX_LOGS = 500;

function fmtTime(time: number): string {
  return new Date(time).toLocaleTimeString("es", { hour12: false });
}

function fmtUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function fmtBytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function DevPage() {
  const toast = useToast();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [logs, setLogs] = useState<DevLogEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [health, setHealth] = useState<DevHealth | null>(null);
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [pkgFilter, setPkgFilter] = useState<string>("all");
  const [autoScroll, setAutoScroll] = useState(true);
  const [area, setArea] = useState<string>("all");
  const [simBusy, setSimBusy] = useState(false);
  const consoleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .get<{ enabled: boolean }>("/api/dev/status")
      .then((status) => setEnabled(status.enabled))
      .catch(() => setEnabled(false));
  }, []);

  useEffect(() => {
    if (enabled !== true) {
      return;
    }
    api
      .get<{ items: DevLogEntry[] }>("/api/dev/logs/history?limit=200")
      .then((result) => setLogs(result.items))
      .catch(() => void 0);
    const source = new EventSource("/api/dev/logs");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (event) => {
      try {
        const entry = JSON.parse(event.data) as DevLogEntry;
        setLogs((prev) => {
          const next = prev.length >= MAX_LOGS ? prev.slice(1) : prev;
          return [...next, entry];
        });
      } catch {
        void 0;
      }
    };
    return () => {
      source.close();
      setConnected(false);
    };
  }, [enabled]);

  useEffect(() => {
    if (enabled !== true) {
      return;
    }
    const loadHealth = () => {
      api
        .get<DevHealth>("/api/dev/health")
        .then(setHealth)
        .catch(() => void 0);
    };
    loadHealth();
    const timer = setInterval(loadHealth, 5000);
    return () => clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    const el = consoleRef.current;
    if (el && autoScroll) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logs, autoScroll]);

  const filtered = useMemo(() => {
    const minLevel =
      LEVELS.find((level) => level.value === levelFilter)?.min ?? 0;
    return logs.filter(
      (entry) =>
        entry.level >= minLevel &&
        (pkgFilter === "all" || entry.pkg === pkgFilter),
    );
  }, [logs, levelFilter, pkgFilter]);

  const runSim = async () => {
    setSimBusy(true);
    try {
      const result = await api.post<{ ok: boolean; reason?: string; pid?: number | null }>(
        `/api/dev/simulate?area=${encodeURIComponent(area)}`,
      );
      if (!result.ok) {
        toast.error("No se pudo lanzar", String(result.reason ?? "desconocido"));
      } else {
        toast.success(
          "Simulacion lanzada",
          `Area ${area}, pid ${result.pid ?? "?"}. Seguila en la consola.`,
        );
      }
    } catch (err) {
      toast.error("No se pudo lanzar", String((err as Error).message));
    } finally {
      setSimBusy(false);
    }
  };

  if (enabled === null) {
    return <Spinner />;
  }

  if (enabled === false) {
    return (
      <div className="app-stack">
        <header className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Sistema</p>
          <h1 className="text-h1">Dev Command Center</h1>
        </header>
        <Card
          title="Command center desactivado"
          subtitle="Las rutas /api/dev/* no estan expuestas en este entorno."
        >
          <EmptyState
            title="Solo disponible en desarrollo"
            description="Levanta la API con NODE_ENV distinto de production o setea DEV_COMMAND_CENTER=true para activarlo."
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Sistema</p>
          <h1 className="text-h1">Dev Command Center</h1>
          <p className="text-body">
            Logs en vivo del proceso (bot + API + simulaciones), metricas y
            disparador del simulateFlow.
          </p>
        </div>
        <span className={connected ? "chip chip--success" : "chip chip--danger"}>
          <span className={`glow-dot ${connected ? "" : "glow-dot--danger"}`} />
          {connected ? "SSE en linea" : "SSE desconectado"}
        </span>
      </header>

      <div className="app-grid app-grid--stats">
        <MetricCard label="Uptime del proceso" value={fmtUptime(health?.uptime ?? 0)} />
        <MetricCard label="RSS" value={health ? fmtBytes(health.memory.rss) : "—"} />
        <MetricCard label="Heap usado" value={health ? fmtBytes(health.memory.heapUsed) : "—"} />
        <MetricCard label="Node" value={health?.node ?? "—"} />
        <MetricCard
          label="Bot uptime"
          value={health?.bot?.uptime != null ? fmtUptime(health.bot.uptime) : "offline"}
        />
        <MetricCard
          label="Guilds en cache"
          value={health?.bot?.guilds != null ? String(health.bot.guilds) : "—"}
        />
      </div>

      <Card
        title="Consola de logs"
        subtitle={`${filtered.length} entrada(s) visibles de ${logs.length} en el buffer`}
        actions={
          <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Select
              className="select"
              style={{ maxWidth: 170, height: 30, padding: "2px 8px" }}
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value)}
              aria-label="Filtro por nivel"
            >
              {LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </Select>
            <Select
              className="select"
              style={{ maxWidth: 170, height: 30, padding: "2px 8px" }}
              value={pkgFilter}
              onChange={(event) => setPkgFilter(event.target.value)}
              aria-label="Filtro por paquete"
            >
              {PKGS.map((pkg) => (
                <option key={pkg.value} value={pkg.value}>
                  {pkg.label}
                </option>
              ))}
            </Select>
            <label className="app-row" style={{ gap: 6, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(event) => setAutoScroll(event.target.checked)}
              />
              <span className="text-body" style={{ fontSize: 12 }}>
                Auto scroll
              </span>
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLogs([])}
              disabled={logs.length === 0}
            >
              Limpiar
            </Button>
          </div>
        }
      >
        {filtered.length === 0 ? (
          <EmptyState
            title="Consola vacia"
            description="Todavia no hay logs con ese filtro. Dispara una accion en el bot o corre una simulacion."
          />
        ) : (
          <div
            ref={consoleRef}
            className="dev-console lg-scroller"
            style={{ maxHeight: 460 }}
          >
            {filtered.map((entry, index) => (
              <LogLine key={index} entry={entry} />
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Simulador"
        subtitle="Corre simulateFlow en un proceso hijo; el output aparece arriba en vivo."
        actions={
          <Button variant="primary" onClick={runSim} loading={simBusy} disabled={simBusy}>
            Correr simulacion
          </Button>
        }
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Select
            className="select"
            style={{ maxWidth: 220 }}
            value={area}
            onChange={(event) => setArea(event.target.value)}
            aria-label="Area de simulacion"
          >
            {AREAS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
          <span className="text-body" style={{ fontSize: 12 }}>
            El filtro por area evita correr el flujo completo cuando solo
            tocas una parte.
          </span>
        </div>
      </Card>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value" style={{ fontSize: 24 }}>
        {value}
      </span>
    </div>
  );
}

function LogLine({ entry }: { entry: DevLogEntry }) {
  const isError = entry.level >= 50;
  const isWarn = !isError && entry.level >= 40;
  const lineClass = entry.event
    ? "dev-line--event"
    : isError
      ? "dev-line--error"
      : isWarn
        ? "dev-line--warn"
        : "";
  return (
    <div className={`dev-line ${lineClass}`}>
      <span className="dev-time">{fmtTime(entry.time)}</span>
      <span className={`dev-pkg dev-pkg--${entry.pkg}`}>{entry.pkg}</span>
      <span className="dev-msg">{entry.msg || " "}</span>
    </div>
  );
}
