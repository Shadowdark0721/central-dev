import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type {
  EconomyConfigDTO,
  EconomyFishDTO,
  EconomyGameConfigDTO,
  EconomyItemDTO,
  EconomyJobDTO,
  EconomyTransactionDTO,
  EconomyTriviaQuestionDTO,
  FishCatchDTO,
} from "@central-dev/shared";
import { ITEM_CATEGORIES, RARITIES } from "@central-dev/shared";
import { api } from "../lib/api-client";
import { Spinner } from "../components/Spinner";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { Field, Input, TextArea } from "../components/Field";
import { Tabs, type TabItem } from "../components/Tabs";
import { Modal } from "../components/Modal";
import { EmptyState } from "../components/EmptyState";
import { DiscordPicker } from "../components/DiscordPicker";
import { DiscordUser } from "../components/DiscordUser";
import { ExportButtons } from "../components/ExportButtons";
import { useToast } from "../lib/toast";
import { Select } from "../components/Select";

type PageTab =
  | "config"
  | "shop"
  | "games"
  | "players"
  | "transactions"
  | "ranking"
  | "jobs"
  | "businesses"
  | "trivia"
  | "fish";

const PAGE_TABS: TabItem<PageTab>[] = [
  { id: "config", label: "Configuracion" },
  { id: "shop", label: "Shop" },
  { id: "games", label: "Minijuegos" },
  { id: "players", label: "Jugadores" },
  { id: "transactions", label: "Transacciones" },
  { id: "ranking", label: "Ranking" },
  { id: "jobs", label: "Trabajos" },
  { id: "businesses", label: "Negocios" },
  { id: "trivia", label: "Trivia" },
  { id: "fish", label: "Peces" },
];

const TRANSACTION_TYPES = [
  "DAILY",
  "WORK",
  "JOB",
  "BUSINESS_PAYOUT",
  "SHOP_BUY",
  "SHOP_SELL",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "GAME_WAGER",
  "GAME_WIN",
  "GAME_LOSS",
  "GEM_REWARD",
  "ITEM_USE",
  "FISHING_SELL",
  "DUNGEON_LOOT",
  "TAX",
  "ADMIN_GRANT",
  "ADMIN_REVOKE",
  "ADMIN_RESET",
  "PRESTIGE",
  "REFUND",
];

const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"];

interface EconomyBusinessDefinitionRow {
  id: string;
  guildId: string;
  name: string;
  baseCost: number;
  basePayout: number;
  payoutIntervalMs: number;
  maxLevel: number;
  enabled: boolean;
  owned?: { level: number; nextPayoutAt: string | null } | null;
}

interface EconomyBusinessRow {
  id: string;
  guildId: string;
  ownerId: string;
  definitionId: string;
  level: number;
  lastPayoutAt: string | null;
  nextPayoutAt: string | null;
  createdAt: string;
  definition: EconomyBusinessDefinitionRow;
}

interface PlayerProfileDTO {
  config: {
    guildId: string;
    currencyName: string;
    gemName: string;
  };
  user: {
    id: string;
    userId: string;
    wallet: number;
    bank: number;
    gems: number;
    totalEarned: number;
    totalSpent: number;
    totalWagered: number;
    totalWon: number;
    dailyStreak: number;
    level: number;
    dungeonLevel: number;
  };
  netWorth: number;
  inventory: {
    itemId: string;
    name: string;
    rarity: string;
    category: string;
    quantity: number;
  }[];
  transactions: EconomyTransactionDTO[];
}

function formatMs(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

export function EconomyPage() {
  const { guildId } = useParams<{ guildId: string }>();
  const [tab, setTab] = useState<PageTab>("config");

  return (
    <div className="app-stack">
      <header className="app-row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="app-stack" style={{ gap: 4 }}>
          <p className="text-meta">Economia</p>
          <h1 className="text-h1">Economia</h1>
          <p className="text-body">
            Moneda, daily, trabajo, shop, minijuegos, negocios y ranking del
            servidor. Todos los cambios se registran en el ledger inmutable.
          </p>
        </div>
        {guildId && <ExportButtons guildId={guildId} kind="economy" label="Ledger" />}
      </header>
      <Tabs
        items={PAGE_TABS}
        value={tab}
        onChange={setTab}
        ariaLabel="Secciones de economia"
      />
      <div>
        {tab === "config" && <ConfigTab guildId={guildId ?? ""} />}
        {tab === "shop" && <ShopTab guildId={guildId ?? ""} />}
        {tab === "games" && <GamesTab guildId={guildId ?? ""} />}
        {tab === "players" && <PlayersTab guildId={guildId ?? ""} />}
        {tab === "transactions" && <TransactionsTab guildId={guildId ?? ""} />}
        {tab === "ranking" && <RankingTab guildId={guildId ?? ""} />}
        {tab === "jobs" && <JobsTab guildId={guildId ?? ""} />}
        {tab === "businesses" && <BusinessesTab guildId={guildId ?? ""} />}
        {tab === "trivia" && <TriviaTab guildId={guildId ?? ""} />}
        {tab === "fish" && <FishTab guildId={guildId ?? ""} />}
      </div>
    </div>
  );
}

function ConfigTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [config, setConfig] = useState<EconomyConfigDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<EconomyConfigDTO>(
        `/api/guilds/${guildId}/economy/config`,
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

  const patch = (key: keyof EconomyConfigDTO, value: string | number | null) => {
    setConfig({ ...config, [key]: value });
  };

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api.put<EconomyConfigDTO>(
        `/api/guilds/${guildId}/economy/config`,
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

  const seed = async () => {
    setBusy(true);
    try {
      const result = await api.post<{
        ok: boolean;
        games: number;
        jobs: number;
        businesses: number;
        fish: number;
        items: number;
        trivia: number;
      }>(`/api/guilds/${guildId}/economy/seed`);
      toast.success(
        "Datos sembrados",
        `${result.games} juegos, ${result.jobs} trabajos, ${result.businesses} negocios, ${result.fish} peces, ${result.items} items, ${result.trivia} preguntas.`,
      );
    } catch (err) {
      toast.error("No se pudieron sembrar los datos", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Moneda"
        subtitle="Nombres de la moneda y las gemas del servidor."
        actions={
          <Button variant="primary" onClick={() => void save()} loading={busy}>
            Guardar configuracion
          </Button>
        }
      >
        <div className="app-grid app-grid--2">
          <Field label="Nombre de la moneda">
            <Input
              value={config.currencyName}
              onChange={(event) => patch("currencyName", event.target.value)}
              maxLength={32}
            />
          </Field>
          <Field label="Nombre de las gemas">
            <Input
              value={config.gemName}
              onChange={(event) => patch("gemName", event.target.value)}
              maxLength={32}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Daily y trabajo"
        subtitle="Recompensa diaria con bonus por racha y cooldown del trabajo."
      >
        <div className="app-grid app-grid--4">
          <Field label="Daily base">
            <Input
              type="number"
              min={0}
              value={config.dailyCoins}
              onChange={(event) => patch("dailyCoins", Number(event.target.value))}
            />
          </Field>
          <Field label="Bonus por racha">
            <Input
              type="number"
              min={0}
              value={config.dailyStreakBonus}
              onChange={(event) => patch("dailyStreakBonus", Number(event.target.value))}
            />
          </Field>
          <Field label="Cooldown de trabajo">
            <Select
              className="select"
              value={String(config.workCooldownMs)}
              onChange={(event) => patch("workCooldownMs", Number(event.target.value))}
              aria-label="Cooldown de trabajo"
            >
              <option value="3600000">1 hora</option>
              <option value="7200000">2 horas</option>
              <option value="21600000">6 horas</option>
              <option value="43200000">12 horas</option>
              <option value="86400000">24 horas</option>
            </Select>
          </Field>
          <Field label="Pago del trabajo">
            <div className="app-row" style={{ gap: 8 }}>
              <Input
                type="number"
                min={0}
                value={config.workMin}
                onChange={(event) => patch("workMin", Number(event.target.value))}
                aria-label="Pago minimo"
              />
              <Input
                type="number"
                min={0}
                value={config.workMax}
                onChange={(event) => patch("workMax", Number(event.target.value))}
                aria-label="Pago maximo"
              />
            </div>
          </Field>
        </div>
      </Card>

      <Card
        title="Impuestos y limites"
        subtitle="Impuesto a las transferencias, saldos iniciales y topes."
      >
        <div className="app-grid app-grid--4">
          <Field label="Impuesto de transferencia (%)">
            <Input
              type="number"
              min={0}
              max={25}
              value={config.transferTaxPercent}
              onChange={(event) => patch("transferTaxPercent", Number(event.target.value))}
            />
          </Field>
          <Field label="Saldo inicial">
            <Input
              type="number"
              min={0}
              value={config.startingBalance}
              onChange={(event) => patch("startingBalance", Number(event.target.value))}
            />
          </Field>
          <Field label="Gemas iniciales">
            <Input
              type="number"
              min={0}
              value={config.startingGems}
              onChange={(event) => patch("startingGems", Number(event.target.value))}
            />
          </Field>
          <Field label="Tope de wallet">
            <Input
              type="number"
              min={0}
              value={config.maxWallet}
              onChange={(event) => patch("maxWallet", Number(event.target.value))}
            />
          </Field>
          <Field label="Tope del banco">
            <Input
              type="number"
              min={0}
              value={config.maxBank}
              onChange={(event) => patch("maxBank", Number(event.target.value))}
            />
          </Field>
        </div>
      </Card>

      <Card
        title="Datos por defecto"
        subtitle="Siembra juegos, trabajos, negocios, peces, items y preguntas de trivia."
        actions={
          <Button variant="ghost" onClick={() => void seed()} loading={busy}>
            Sembrar datos
          </Button>
        }
      >
        <p className="text-body">
          El sembrado es idempotente: no duplica items ni preguntas ya
          existentes y respeta los que hayas editado.
        </p>
      </Card>
    </div>
  );
}

interface ItemFormState {
  name: string;
  description: string;
  priceCoins: string;
  priceGems: string;
  sellPrice: string;
  rarity: string;
  category: string;
  roleId: string;
  effect: string;
  stock: string;
  maxOwned: string;
  enabled: boolean;
}

function emptyItemForm(): ItemFormState {
  return {
    name: "",
    description: "",
    priceCoins: "0",
    priceGems: "0",
    sellPrice: "0",
    rarity: "COMMON",
    category: "CONSUMABLE",
    roleId: "",
    effect: "",
    stock: "",
    maxOwned: "1",
    enabled: true,
  };
}

function itemFormFrom(item: EconomyItemDTO): ItemFormState {
  return {
    name: item.name,
    description: item.description ?? "",
    priceCoins: String(item.priceCoins),
    priceGems: String(item.priceGems),
    sellPrice: String(item.sellPrice),
    rarity: item.rarity,
    category: item.category,
    roleId: item.roleId ?? "",
    effect: item.effect ? JSON.stringify(item.effect, null, 2) : "",
    stock: item.stock === null ? "" : String(item.stock),
    maxOwned: String(item.maxOwned),
    enabled: item.enabled,
  };
}

function ItemModal({
  open,
  guildId,
  item,
  onClose,
  onSaved,
}: {
  open: boolean;
  guildId: string;
  item: EconomyItemDTO | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<ItemFormState>(emptyItemForm());
  const [busy, setBusy] = useState(false);
  const [effectError, setEffectError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(item ? itemFormFrom(item) : emptyItemForm());
      setEffectError(null);
    }
  }, [open, item]);

  const patch = (key: keyof ItemFormState, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async () => {
    setBusy(true);
    setEffectError(null);
    let effect: Record<string, unknown> | null = null;
    if (form.effect.trim() !== "") {
      try {
        effect = JSON.parse(form.effect) as Record<string, unknown>;
      } catch {
        setEffectError("El JSON del efecto no es valido.");
        setBusy(false);
        return;
      }
    }
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      priceCoins: Number(form.priceCoins) || 0,
      priceGems: Number(form.priceGems) || 0,
      sellPrice: Number(form.sellPrice) || 0,
      rarity: form.rarity,
      category: form.category,
      roleId: form.category === "ROLE" ? form.roleId || null : null,
      effect,
      stock: form.stock === "" ? null : Number(form.stock),
      maxOwned: Number(form.maxOwned) || 1,
      enabled: form.enabled,
    };
    try {
      if (item) {
        await api.put(`/api/guilds/${guildId}/economy/items/${item.id}`, body);
      } else {
        await api.post(`/api/guilds/${guildId}/economy/items`, body);
      }
      toast.success(item ? "Item actualizado" : "Item creado");
      onSaved();
      onClose();
    } catch (err) {
      toast.error("No se pudo guardar el item", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? `Editar ${item.name}` : "Nuevo item"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} loading={busy}>
            Guardar
          </Button>
        </>
      }
      width={640}
    >
      <div className="app-stack">
        <div className="app-grid app-grid--2">
          <Field label="Nombre" required>
            <Input
              value={form.name}
              onChange={(event) => patch("name", event.target.value)}
              maxLength={64}
            />
          </Field>
          <Field label="Categoria">
            <Select
              className="select"
              value={form.category}
              onChange={(event) => {
                patch("category", event.target.value);
                if (event.target.value !== "ROLE") {
                  patch("roleId", "");
                }
              }}
              aria-label="Categoria del item"
            >
              {ITEM_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Descripcion">
          <TextArea
            value={form.description}
            onChange={(event) => patch("description", event.target.value)}
            maxLength={2000}
            rows={2}
          />
        </Field>
        <div className="app-grid app-grid--4">
          <Field label="Precio (monedas)">
            <Input
              type="number"
              min={0}
              value={form.priceCoins}
              onChange={(event) => patch("priceCoins", event.target.value)}
            />
          </Field>
          <Field label="Precio (gemas)">
            <Input
              type="number"
              min={0}
              value={form.priceGems}
              onChange={(event) => patch("priceGems", event.target.value)}
            />
          </Field>
          <Field label="Precio de venta">
            <Input
              type="number"
              min={0}
              value={form.sellPrice}
              onChange={(event) => patch("sellPrice", event.target.value)}
            />
          </Field>
          <Field label="Rareza">
            <Select
              className="select"
              value={form.rarity}
              onChange={(event) => patch("rarity", event.target.value)}
              aria-label="Rareza del item"
            >
              {RARITIES.map((rarity) => (
                <option key={rarity} value={rarity}>
                  {rarity}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="app-grid app-grid--2">
          <Field label="Stock" hint="Vacio = ilimitado.">
            <Input
              type="number"
              min={0}
              value={form.stock}
              onChange={(event) => patch("stock", event.target.value)}
              placeholder="Ilimitado"
            />
          </Field>
          <Field label="Maximo por jugador">
            <Input
              type="number"
              min={1}
              value={form.maxOwned}
              onChange={(event) => patch("maxOwned", event.target.value)}
            />
          </Field>
        </div>
        {form.category === "ROLE" && (
          <Field label="Rol a asignar" required>
            <DiscordPicker
              guildId={guildId}
              kind="role"
              value={form.roleId}
              onChange={(value) => patch("roleId", value)}
              placeholder="Elegir rol..."
            />
          </Field>
        )}
        <Field
          label="Efecto (JSON)"
          hint={
            form.category === "BOOSTER"
              ? 'Ej: {"type":"LUCK_BOOST","value":20,"durationMs":1800000}'
              : "Vacio = sin efecto."
          }
          error={effectError ?? undefined}
        >
          <TextArea
            value={form.effect}
            onChange={(event) => patch("effect", event.target.value)}
            rows={4}
            placeholder='{"type":"COINS","value":500}'
            className="text-mono"
          />
        </Field>
        <Field label="Habilitado">
          <Button
            variant={form.enabled ? "primary" : "ghost"}
            onClick={() => patch("enabled", !form.enabled)}
            disabled={busy}
          >
            {form.enabled ? "Si" : "No"}
          </Button>
        </Field>
      </div>
    </Modal>
  );
}

function ShopTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [items, setItems] = useState<EconomyItemDTO[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EconomyItemDTO | null>(null);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<EconomyItemDTO[]>(
        `/api/guilds/${guildId}/economy/items`,
      );
      setItems(data);
    } catch (err) {
      toast.error("No se pudo cargar el shop", String((err as Error).message));
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const remove = async (item: EconomyItemDTO) => {
    try {
      await api.del(`/api/guilds/${guildId}/economy/items/${item.id}`);
      toast.success("Item eliminado");
      void reload();
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Catalogo del shop"
        subtitle="Los items de categoria ROLE asignan el rol al comprarlos y los LUCKY_BOX se abren al instante."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            Nuevo item
          </Button>
        }
      >
        {!items ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState
            title="Shop vacio"
            description="Crea un item o sembra los datos por defecto desde la pestaña Configuracion."
          />
        ) : (
          <div className="app-stack">
            {items.map((item) => (
              <Card key={item.id} tight>
                <div
                  className="app-row"
                  style={{ justifyContent: "space-between", gap: 12 }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                      <p className="card-title" style={{ fontSize: 14 }}>
                        {item.name}
                      </p>
                      <span className="chip">{item.rarity}</span>
                      <span className="chip">{item.category}</span>
                      {!item.enabled && <span className="chip chip--danger">Desactivado</span>}
                    </div>
                    {item.description && (
                      <p
                        className="text-body"
                        style={{ fontSize: 13, marginTop: 4 }}
                      >
                        {item.description}
                      </p>
                    )}
                    <p className="text-meta" style={{ fontSize: 12, marginTop: 4 }}>
                      {item.priceCoins > 0 ? `${item.priceCoins} monedas` : ""}
                      {item.priceCoins > 0 && item.priceGems > 0 ? " + " : ""}
                      {item.priceGems > 0 ? `${item.priceGems} gemas` : ""}
                      {item.sellPrice > 0 ? ` | venta ${item.sellPrice}` : ""}
                      {item.stock !== null ? ` | stock ${item.stock}` : " | stock ilimitado"}
                      {" | max "}
                      {item.maxOwned}
                    </p>
                  </div>
                  <div className="app-row" style={{ gap: 8 }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(item);
                        setModalOpen(true);
                      }}
                    >
                      Editar
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => void remove(item)}>
                      Eliminar
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>
      <ItemModal
        open={modalOpen}
        guildId={guildId}
        item={editing}
        onClose={() => setModalOpen(false)}
        onSaved={() => void reload()}
      />
    </div>
  );
}

function GamesTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [games, setGames] = useState<EconomyGameConfigDTO[] | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<EconomyGameConfigDTO[]>(
        `/api/guilds/${guildId}/economy/games`,
      );
      setGames(data);
    } catch (err) {
      toast.error("No se pudieron cargar los juegos", String((err as Error).message));
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const patch = (
    gameId: string,
    key: keyof EconomyGameConfigDTO,
    value: number | boolean,
  ) => {
    setGames(
      (current) =>
        current?.map((game) =>
          game.game === gameId ? { ...game, [key]: value } : game,
        ) ?? current,
    );
  };

  const save = async (game: EconomyGameConfigDTO) => {
    setBusy(true);
    try {
      const updated = await api.put<EconomyGameConfigDTO>(
        `/api/guilds/${guildId}/economy/games/${game.game}`,
        {
          enabled: game.enabled,
          minBet: game.minBet,
          maxBet: game.maxBet,
          houseEdgePercent: game.houseEdgePercent,
        },
      );
      setGames(
        (current) =>
          current?.map((entry) => (entry.game === game.game ? updated : entry)) ??
          current,
      );
      toast.success(`${game.game} actualizado`);
    } catch (err) {
      toast.error("No se pudo guardar el juego", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Minijuegos"
        subtitle="Activa o desactiva cada juego y ajusta apuestas y ventaja de la casa."
      >
        {!games ? (
          <Spinner />
        ) : games.length === 0 ? (
          <EmptyState
            title="Sin juegos configurados"
            description="Sembra los datos por defecto desde la pestaña Configuracion."
          />
        ) : (
          <div className="app-stack">
            {games.map((game) => (
              <Card key={game.game} tight>
                <div
                  className="app-row"
                  style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
                >
                  <div className="app-row" style={{ gap: 10, alignItems: "center" }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {game.game}
                    </p>
                    <span className={game.enabled ? "chip chip--success" : "chip chip--danger"}>
                      {game.enabled ? "Activado" : "Desactivado"}
                    </span>
                  </div>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <Field label="Min">
                      <Input
                        type="number"
                        min={1}
                        value={game.minBet}
                        onChange={(event) =>
                          patch(game.game, "minBet", Number(event.target.value))
                        }
                        style={{ width: 90 }}
                      />
                    </Field>
                    <Field label="Max">
                      <Input
                        type="number"
                        min={1}
                        value={game.maxBet}
                        onChange={(event) =>
                          patch(game.game, "maxBet", Number(event.target.value))
                        }
                        style={{ width: 110 }}
                      />
                    </Field>
                    <Field label="Edge %">
                      <Input
                        type="number"
                        min={0}
                        max={25}
                        value={game.houseEdgePercent}
                        onChange={(event) =>
                          patch(game.game, "houseEdgePercent", Number(event.target.value))
                        }
                        style={{ width: 80 }}
                      />
                    </Field>
                    <Button
                      variant={game.enabled ? "danger" : "primary"}
                      size="sm"
                      onClick={() => patch(game.game, "enabled", !game.enabled)}
                      disabled={busy}
                    >
                      {game.enabled ? "Desactivar" : "Activar"}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void save(game)}
                      loading={busy}
                    >
                      Guardar
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function PlayersTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [searchId, setSearchId] = useState("");
  const [profile, setProfile] = useState<PlayerProfileDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustCurrency, setAdjustCurrency] = useState<"COINS" | "GEMS">("COINS");
  const [adjustAmount, setAdjustAmount] = useState("0");
  const [adjustReason, setAdjustReason] = useState("");

  const load = useCallback(async (id: string) => {
    if (!id.trim()) return;
    setBusy(true);
    try {
      const data = await api.get<PlayerProfileDTO>(
        `/api/guilds/${guildId}/economy/players/${encodeURIComponent(id.trim())}`,
      );
      setProfile(data);
    } catch (err) {
      toast.error("No se pudo cargar el jugador", String((err as Error).message));
      setProfile(null);
    } finally {
      setBusy(false);
    }
  }, [guildId, toast]);

  useEffect(() => {
    if (searchId) {
      void load(searchId);
    }
  }, [searchId, load]);

  const adjust = async () => {
    setBusy(true);
    try {
      const result = await api.post<{ ok: boolean; balance: number; error?: string }>(
        `/api/guilds/${guildId}/economy/players/${encodeURIComponent(searchId)}/adjust`,
        {
          currency: adjustCurrency,
          amount: Number(adjustAmount) || 0,
          reason: adjustReason.trim() || undefined,
        },
      );
      if (!result.ok) {
        toast.error("No se pudo ajustar", result.error ?? "desconocido");
      } else {
        toast.success(
          "Balance ajustado",
          `Saldo actual: ${result.balance}`,
        );
        setAdjustOpen(false);
        void load(searchId);
      }
    } catch (err) {
      toast.error("No se pudo ajustar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!window.confirm("Seguro que queres resetear este jugador? Se pierden saldo, inventario y rachas.")) {
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<{ ok: boolean; error?: string }>(
        `/api/guilds/${guildId}/economy/players/${encodeURIComponent(searchId)}/reset`,
      );
      if (!result.ok) {
        toast.error("No se pudo resetear", result.error ?? "desconocido");
      } else {
        toast.success("Jugador reseteado");
        void load(searchId);
      }
    } catch (err) {
      toast.error("No se pudo resetear", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Buscar jugador"
        subtitle="Pega el ID de Discord del usuario para ver su perfil economico."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="ID de usuario de Discord"
            style={{ maxWidth: 320 }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setSearchId(userId.trim());
              }
            }}
          />
          <Button
            variant="ghost"
            onClick={() => setSearchId(userId.trim())}
            disabled={busy}
          >
            Buscar
          </Button>
        </div>
      </Card>

      {searchId && !profile && !busy && (
        <EmptyState
          title="Jugador no encontrado"
          description="Ese usuario todavia no tiene actividad economica en el servidor."
        />
      )}

      {profile && (
        <>
          <Card
            title="Perfil"
            subtitle={`Jugador ${profile.user.userId}`}
            actions={
              <div className="app-row" style={{ gap: 8 }}>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setAdjustOpen(true)}
                  disabled={busy}
                >
                  Ajustar balance
                </Button>
                <Button variant="danger" size="sm" onClick={() => void reset()} disabled={busy}>
                  Resetear
                </Button>
              </div>
            }
          >
            <div className="app-grid app-grid--4">
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Wallet</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.wallet} {profile.config.currencyName}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Banco</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.bank}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Gemas</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.gems} {profile.config.gemName}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Patrimonio</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.netWorth}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Nivel</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.level}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Racha daily</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.dailyStreak}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Nivel dungeon</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.dungeonLevel}
                </span>
              </div>
              <div className="app-stack" style={{ gap: 2 }}>
                <span className="stat-card__label">Total ganado</span>
                <span className="stat-card__value" style={{ fontSize: 20 }}>
                  {profile.user.totalEarned}
                </span>
              </div>
            </div>
          </Card>

          <Card
            title="Inventario"
            subtitle={profile.inventory.length === 0 ? "Vacio" : `${profile.inventory.length} lineas`}
          >
            {profile.inventory.length === 0 ? (
              <EmptyState title="Inventario vacio" description="El jugador no tiene items." />
            ) : (
              <div className="app-stack">
                {profile.inventory.map((entry) => (
                  <div
                    key={entry.itemId}
                    className="app-row"
                    style={{ justifyContent: "space-between", gap: 12 }}
                  >
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {entry.name}
                    </span>
                    <span className="text-meta">
                      {entry.rarity} · {entry.category} · x{entry.quantity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Ultimos movimientos"
            subtitle={profile.transactions.length === 0 ? "Sin movimientos" : "Los 20 mas recientes"}
          >
            {profile.transactions.length === 0 ? (
              <EmptyState title="Sin movimientos" description="El jugador no tiene transacciones." />
            ) : (
              <TransactionList items={profile.transactions} />
            )}
          </Card>
        </>
      )}

      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Ajustar balance"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdjustOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void adjust()} loading={busy}>
              Aplicar
            </Button>
          </>
        }
      >
        <div className="app-stack">
          <div className="app-grid app-grid--2">
            <Field label="Moneda">
              <Select
                className="select"
                value={adjustCurrency}
                onChange={(event) =>
                  setAdjustCurrency(event.target.value === "GEMS" ? "GEMS" : "COINS")
                }
                aria-label="Moneda del ajuste"
              >
                <option value="COINS">Monedas</option>
                <option value="GEMS">Gemas</option>
              </Select>
            </Field>
            <Field label="Monto" hint="Usa signo negativo para debitar.">
              <Input
                type="number"
                value={adjustAmount}
                onChange={(event) => setAdjustAmount(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Razon">
            <Input
              value={adjustReason}
              onChange={(event) => setAdjustReason(event.target.value)}
              maxLength={200}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function TransactionList({ items }: { items: EconomyTransactionDTO[] }) {
  return (
    <div className="app-stack">
      {items.map((transaction) => (
        <div
          key={transaction.id}
          className="app-row"
          style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
        >
          <div className="app-row" style={{ gap: 10, flexWrap: "wrap" }}>
            <span
              className={
                transaction.amount > 0 ? "chip chip--success" : "chip chip--danger"
              }
            >
              {transaction.amount > 0 ? "+" : ""}
              {transaction.amount} {transaction.currency.toLowerCase()}
            </span>
            <span className="text-meta" style={{ fontSize: 12 }}>
              {transaction.type}
            </span>
            {transaction.userId && (
              <DiscordUser
                userId={transaction.userId}
                name={null}
                avatarUrl={null}
                size="sm"
                monoId={false}
              />
            )}
          </div>
          <span className="text-meta" style={{ fontSize: 12 }}>
            {new Date(transaction.createdAt).toLocaleString("es")}
            {" · saldo "}
            {transaction.balanceAfter}
          </span>
        </div>
      ))}
    </div>
  );
}

function TransactionsTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [userId, setUserId] = useState("");
  const [searchUserId, setSearchUserId] = useState("");
  const [type, setType] = useState("");
  const [data, setData] = useState<{
    items: EconomyTransactionDTO[];
    total: number;
    page: number;
    pageSize: number;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const pageSize = 25;

  const reload = useCallback(async () => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
    });
    if (searchUserId) params.set("userId", searchUserId);
    if (type) params.set("type", type);
    setBusy(true);
    try {
      const result = await api.get<{
        items: EconomyTransactionDTO[];
        total: number;
        page: number;
        pageSize: number;
      }>(`/api/guilds/${guildId}/economy/transactions?${params.toString()}`);
      setData(result);
    } catch (err) {
      toast.error("No se pudieron cargar las transacciones", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }, [guildId, searchUserId, type, page, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / pageSize)) : 1;

  return (
    <div className="app-stack">
      <Card
        title="Filtros"
        subtitle="Filtra el ledger por usuario o tipo de transaccion."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="ID de usuario"
            style={{ maxWidth: 260 }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                setSearchUserId(userId.trim());
                setPage(1);
              }
            }}
          />
          <Select
            className="select"
            style={{ maxWidth: 220 }}
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
            aria-label="Tipo de transaccion"
          >
            <option value="">Todos los tipos</option>
            {TRANSACTION_TYPES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <Button
            variant="ghost"
            onClick={() => {
              setSearchUserId(userId.trim());
              setPage(1);
            }}
            disabled={busy}
          >
            Buscar
          </Button>
          {(searchUserId || type) && (
            <Button
              variant="ghost"
              onClick={() => {
                setUserId("");
                setSearchUserId("");
                setType("");
                setPage(1);
              }}
            >
              Limpiar
            </Button>
          )}
        </div>
      </Card>

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Sin transacciones"
          description="No hay movimientos con ese filtro."
        />
      ) : (
        <Card
          title="Ledger"
          subtitle={`${data.total} movimientos en total`}
        >
          <TransactionList items={data.items} />
          {totalPages > 1 && (
            <div className="app-row" style={{ gap: 12, justifyContent: "flex-end", marginTop: 12 }}>
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1 || busy}
                onClick={() => setPage((current) => current - 1)}
              >
                Anterior
              </Button>
              <span className="text-meta">
                Pagina {data.page} de {totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= totalPages || busy}
                onClick={() => setPage((current) => current + 1)}
              >
                Siguiente
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function RankingTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [period, setPeriod] = useState("");
  const [by, setBy] = useState<"wallet" | "gems" | "netWorth">("wallet");
  const [entries, setEntries] = useState<{ userId: string; total: number }[] | null>(null);

  const reload = useCallback(async () => {
    const params = new URLSearchParams({ by });
    if (period) params.set("period", period);
    try {
      const result = await api.get<{
        items: { userId: string; total: number }[];
        total: number;
      }>(`/api/guilds/${guildId}/economy/leaderboard?${params.toString()}`);
      setEntries(result.items);
    } catch (err) {
      toast.error("No se pudo cargar el ranking", String((err as Error).message));
    }
  }, [guildId, period, by, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const label =
    by === "gems" ? "gemas" : by === "netWorth" ? "patrimonio" : "monedas";

  return (
    <div className="app-stack">
      <Card
        title="Top del servidor"
        subtitle="Los 10 mejores jugadores por el criterio elegido."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Select
            className="select"
            value={by}
            onChange={(event) =>
              setBy(event.target.value as "wallet" | "gems" | "netWorth")
            }
            aria-label="Criterio del ranking"
          >
            <option value="wallet">Monedas</option>
            <option value="gems">Gemas</option>
            <option value="netWorth">Patrimonio</option>
          </Select>
          <Select
            className="select"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            aria-label="Periodo del ranking"
          >
            <option value="">Todo el historial</option>
            <option value="WEEKLY">Ultima semana</option>
            <option value="MONTHLY">Ultimo mes</option>
          </Select>
        </div>
      </Card>

      {!entries ? (
        <Spinner />
      ) : entries.length === 0 ? (
        <EmptyState
          title="Ranking vacio"
          description="Todavia no hay jugadores con saldo en ese criterio."
        />
      ) : (
        <Card title={`Top 10 por ${label}`}>
          <div className="app-stack">
            {entries.map((entry, index) => (
              <div
                key={entry.userId}
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12 }}
              >
                <div className="app-row" style={{ gap: 12, minWidth: 0 }}>
                  <span className="text-meta" style={{ width: 24 }}>
                    {index + 1}
                  </span>
                  <DiscordUser
                    userId={entry.userId}
                    name={null}
                    avatarUrl={null}
                    size="sm"
                    monoId={false}
                  />
                </div>
                <span className="text-mono">
                  {entry.total} {label}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function JobsTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [jobs, setJobs] = useState<EconomyJobDTO[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EconomyJobDTO | null>(null);
  const [form, setForm] = useState({
    name: "",
    minPay: "50",
    maxPay: "120",
    minLevel: "1",
    cooldownMs: "3600000",
  });
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<EconomyJobDTO[]>(
        `/api/guilds/${guildId}/economy/jobs`,
      );
      setJobs(data);
    } catch (err) {
      toast.error("No se pudieron cargar los trabajos", String((err as Error).message));
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", minPay: "50", maxPay: "120", minLevel: "1", cooldownMs: "3600000" });
    setModalOpen(true);
  };

  const openEdit = (job: EconomyJobDTO) => {
    setEditing(job);
    setForm({
      name: job.name,
      minPay: String(job.minPay),
      maxPay: String(job.maxPay),
      minLevel: String(job.minLevel),
      cooldownMs: String(job.cooldownMs),
    });
    setModalOpen(true);
  };

  const save = async () => {
    setBusy(true);
    const body = {
      name: form.name.trim(),
      minPay: Number(form.minPay) || 0,
      maxPay: Number(form.maxPay) || 0,
      minLevel: Number(form.minLevel) || 1,
      cooldownMs: Number(form.cooldownMs) || 3600_000,
    };
    try {
      if (editing) {
        await api.put(`/api/guilds/${guildId}/economy/jobs/${editing.id}`, body);
      } else {
        await api.post(`/api/guilds/${guildId}/economy/jobs`, body);
      }
      toast.success(editing ? "Trabajo actualizado" : "Trabajo creado");
      setModalOpen(false);
      void reload();
    } catch (err) {
      toast.error("No se pudo guardar el trabajo", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (job: EconomyJobDTO) => {
    try {
      await api.del(`/api/guilds/${guildId}/economy/jobs/${job.id}`);
      toast.success("Trabajo eliminado");
      void reload();
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Trabajos"
        subtitle="Cada trabajo paga entre un minimo y un maximo, condicionado al nivel del jugador."
        actions={
          <Button variant="primary" onClick={openCreate}>
            Nuevo trabajo
          </Button>
        }
      >
        {!jobs ? (
          <Spinner />
        ) : jobs.length === 0 ? (
          <EmptyState
            title="Sin trabajos"
            description="Crea un trabajo o sembra los datos por defecto."
          />
        ) : (
          <div className="app-stack">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
              >
                <div style={{ minWidth: 0 }}>
                  <p className="card-title" style={{ fontSize: 14 }}>
                    {job.name}
                  </p>
                  <p className="text-meta" style={{ fontSize: 12 }}>
                    {job.minPay}-{job.maxPay} monedas · nivel {job.minLevel} · cooldown{" "}
                    {formatMs(job.cooldownMs)}
                  </p>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(job)}>
                    Editar
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => void remove(job)}>
                    Eliminar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${editing.name}` : "Nuevo trabajo"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={busy}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="app-stack">
          <Field label="Nombre" required>
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              maxLength={64}
            />
          </Field>
          <div className="app-grid app-grid--4">
            <Field label="Pago minimo">
              <Input
                type="number"
                min={0}
                value={form.minPay}
                onChange={(event) => setForm({ ...form, minPay: event.target.value })}
              />
            </Field>
            <Field label="Pago maximo">
              <Input
                type="number"
                min={0}
                value={form.maxPay}
                onChange={(event) => setForm({ ...form, maxPay: event.target.value })}
              />
            </Field>
            <Field label="Nivel minimo">
              <Input
                type="number"
                min={1}
                value={form.minLevel}
                onChange={(event) => setForm({ ...form, minLevel: event.target.value })}
              />
            </Field>
            <Field label="Cooldown">
              <Select
                className="select"
                value={form.cooldownMs}
                onChange={(event) => setForm({ ...form, cooldownMs: event.target.value })}
                aria-label="Cooldown del trabajo"
              >
                <option value="3600000">1 hora</option>
                <option value="7200000">2 horas</option>
                <option value="21600000">6 horas</option>
                <option value="43200000">12 horas</option>
                <option value="86400000">24 horas</option>
              </Select>
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function BusinessesTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [ownerId, setOwnerId] = useState("");
  const [data, setData] = useState<{
    definitions: EconomyBusinessDefinitionRow[];
    owned: EconomyBusinessRow[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const query = ownerId ? `?ownerId=${encodeURIComponent(ownerId)}` : "";
      const result = await api.get<{
        definitions: EconomyBusinessDefinitionRow[];
        owned: EconomyBusinessRow[];
      }>(`/api/guilds/${guildId}/economy/businesses${query}`);
      setData(result);
    } catch (err) {
      toast.error("No se pudieron cargar los negocios", String((err as Error).message));
    }
  }, [guildId, ownerId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (
    definitionId: string,
    action: "buy" | "upgrade",
    name: string,
  ) => {
    if (!ownerId.trim()) {
      toast.error("Falta el ownerId", "Pega el ID del jugador para comprar o mejorar.");
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<{ ok: boolean; message?: string; error?: string }>(
        `/api/guilds/${guildId}/economy/businesses/${definitionId}/${action}`,
        { ownerId: ownerId.trim() },
      );
      if (!result.ok) {
        toast.error("No se pudo completar", result.error ?? "desconocido");
      } else {
        toast.success(action === "buy" ? "Negocio comprado" : "Negocio mejorado", result.message);
        void reload();
      }
    } catch (err) {
      toast.error("No se pudo completar", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Negocios pasivos"
        subtitle="Generan monedas con el tiempo. El pago pendiente se cobra solo al consultar."
      >
        <div className="app-row" style={{ gap: 12, flexWrap: "wrap" }}>
          <Input
            value={ownerId}
            onChange={(event) => setOwnerId(event.target.value)}
            placeholder="ID del jugador (ownerId)"
            style={{ maxWidth: 320 }}
          />
          <Button variant="ghost" onClick={() => void reload()} disabled={busy}>
            Consultar
          </Button>
        </div>
        <p className="text-meta" style={{ fontSize: 12, marginTop: 8 }}>
          Sin ownerId se muestra solo el catalogo. Con ownerId podes comprar y mejorar.
        </p>
      </Card>

      {!data ? (
        <Spinner />
      ) : (
        <>
          <Card title="Catalogo">
            <div className="app-stack">
              {data.definitions.map((definition) => (
                <div
                  key={definition.id}
                  className="app-row"
                  style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
                >
                  <div style={{ minWidth: 0 }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {definition.name}
                    </p>
                    <p className="text-meta" style={{ fontSize: 12 }}>
                      Costo {definition.baseCost} · paga {definition.basePayout}/ciclo ·{" "}
                      {formatMs(definition.payoutIntervalMs)} · max nivel{" "}
                      {definition.maxLevel}
                    </p>
                  </div>
                  <div className="app-row" style={{ gap: 8 }}>
                    {definition.owned ? (
                      <span className="chip chip--success">
                        Nivel {definition.owned.level}
                      </span>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void run(definition.id, "buy", definition.name)}
                        disabled={busy}
                      >
                        Comprar
                      </Button>
                    )}
                    {definition.owned && definition.owned.level < definition.maxLevel && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          void run(definition.id, "upgrade", definition.name)
                        }
                        disabled={busy}
                      >
                        Mejorar
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {data.owned.length > 0 && (
            <Card title={`Negocios de ${ownerId}`}>
              <div className="app-stack">
                {data.owned.map((business) => (
                  <div
                    key={business.id}
                    className="app-row"
                    style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
                  >
                    <span className="card-title" style={{ fontSize: 14 }}>
                      {business.definition.name}
                    </span>
                    <span className="text-meta">
                      Nivel {business.level} · proximo pago{" "}
                      {business.nextPayoutAt
                        ? new Date(business.nextPayoutAt).toLocaleString("es")
                        : "pendiente"}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function TriviaTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [questions, setQuestions] = useState<EconomyTriviaQuestionDTO[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EconomyTriviaQuestionDTO | null>(null);
  const [form, setForm] = useState({
    question: "",
    option0: "",
    option1: "",
    option2: "",
    option3: "",
    answerIndex: "0",
    category: "General",
    difficulty: "MEDIUM",
    reward: "50",
  });
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const data = await api.get<EconomyTriviaQuestionDTO[]>(
        `/api/guilds/${guildId}/economy/trivia/questions`,
      );
      setQuestions(data);
    } catch (err) {
      toast.error("No se pudieron cargar las preguntas", String((err as Error).message));
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      question: "",
      option0: "",
      option1: "",
      option2: "",
      option3: "",
      answerIndex: "0",
      category: "General",
      difficulty: "MEDIUM",
      reward: "50",
    });
    setModalOpen(true);
  };

  const openEdit = (question: EconomyTriviaQuestionDTO) => {
    setEditing(question);
    const options = [...question.options]
      .sort((a, b) => a.index - b.index)
      .map((option) => option.text);
    setForm({
      question: question.question,
      option0: options[0] ?? "",
      option1: options[1] ?? "",
      option2: options[2] ?? "",
      option3: options[3] ?? "",
      answerIndex: String(question.answerIndex),
      category: question.category,
      difficulty: question.difficulty,
      reward: String(question.reward),
    });
    setModalOpen(true);
  };

  const save = async () => {
    setBusy(true);
    const options = [form.option0, form.option1, form.option2, form.option3]
      .map((text, index) => ({ index, text: text.trim() }))
      .filter((option) => option.text !== "");
    const answerIndex = Number(form.answerIndex) || 0;
    if (options.length < 2) {
      toast.error("Faltan opciones", "Necesitas al menos dos opciones.");
      setBusy(false);
      return;
    }
    const body = {
      question: form.question.trim(),
      options,
      answerIndex: Math.min(answerIndex, options.length - 1),
      category: form.category.trim(),
      difficulty: form.difficulty,
      reward: Number(form.reward) || 0,
    };
    try {
      if (editing) {
        await api.put(`/api/guilds/${guildId}/economy/trivia/questions/${editing.id}`, body);
      } else {
        await api.post(`/api/guilds/${guildId}/economy/trivia/questions`, body);
      }
      toast.success(editing ? "Pregunta actualizada" : "Pregunta creada");
      setModalOpen(false);
      void reload();
    } catch (err) {
      toast.error("No se pudo guardar la pregunta", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (question: EconomyTriviaQuestionDTO) => {
    try {
      await api.del(`/api/guilds/${guildId}/economy/trivia/questions/${question.id}`);
      toast.success("Pregunta eliminada");
      void reload();
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Preguntas de trivia"
        subtitle="El minijuego /trivia elige una pregunta al azar y paga la recompensa si acertas."
        actions={
          <Button variant="primary" onClick={openCreate}>
            Nueva pregunta
          </Button>
        }
      >
        {!questions ? (
          <Spinner />
        ) : questions.length === 0 ? (
          <EmptyState
            title="Sin preguntas"
            description="Crea una pregunta o sembra las por defecto desde Configuracion."
          />
        ) : (
          <div className="app-stack">
            {questions.map((question) => (
              <div
                key={question.id}
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
              >
                <div style={{ minWidth: 0 }}>
                  <p className="card-title" style={{ fontSize: 14 }}>
                    {question.question}
                  </p>
                  <p className="text-meta" style={{ fontSize: 12 }}>
                    {question.category} · {question.difficulty} · premio{" "}
                    {question.reward} · respuesta:{" "}
                    {question.options
                      .find((option) => option.index === question.answerIndex)
                      ?.text ?? "?"}
                  </p>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(question)}>
                    Editar
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void remove(question)}
                  >
                    Eliminar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar pregunta" : "Nueva pregunta"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={busy}>
              Guardar
            </Button>
          </>
        }
        width={640}
      >
        <div className="app-stack">
          <Field label="Pregunta" required>
            <TextArea
              value={form.question}
              onChange={(event) => setForm({ ...form, question: event.target.value })}
              maxLength={500}
              rows={2}
            />
          </Field>
          <div className="app-grid app-grid--2">
            {[0, 1, 2, 3].map((index) => (
              <Field key={index} label={`Opcion ${index + 1}`}>
                <Input
                  value={form[`option${index}` as keyof typeof form] as string}
                  onChange={(event) =>
                    setForm({ ...form, [`option${index}`]: event.target.value })
                  }
                  maxLength={200}
                />
              </Field>
            ))}
          </div>
          <div className="app-grid app-grid--4">
            <Field label="Respuesta correcta">
              <Select
                className="select"
                value={form.answerIndex}
                onChange={(event) => setForm({ ...form, answerIndex: event.target.value })}
                aria-label="Respuesta correcta"
              >
                {[0, 1, 2, 3].map((index) => (
                  <option key={index} value={String(index)}>
                    Opcion {index + 1}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Categoria">
              <Input
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                maxLength={64}
              />
            </Field>
            <Field label="Dificultad">
              <Select
                className="select"
                value={form.difficulty}
                onChange={(event) => setForm({ ...form, difficulty: event.target.value })}
                aria-label="Dificultad"
              >
                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>
                    {difficulty}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Premio">
              <Input
                type="number"
                min={0}
                value={form.reward}
                onChange={(event) => setForm({ ...form, reward: event.target.value })}
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function FishTab({ guildId }: { guildId: string }) {
  const toast = useToast();
  const [fish, setFish] = useState<EconomyFishDTO[] | null>(null);
  const [catches, setCatches] = useState<FishCatchDTO[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EconomyFishDTO | null>(null);
  const [form, setForm] = useState({
    name: "",
    rarity: "COMMON",
    minLength: "10",
    maxLength: "30",
    baseValue: "10",
    weightMin: "",
    weightMax: "",
  });
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [fishData, catchesData] = await Promise.all([
        api.get<EconomyFishDTO[]>(`/api/guilds/${guildId}/economy/fish`),
        api.get<FishCatchDTO[]>(`/api/guilds/${guildId}/economy/fish/catches`),
      ]);
      setFish(fishData);
      setCatches(catchesData);
    } catch (err) {
      toast.error("No se pudieron cargar los peces", String((err as Error).message));
    }
  }, [guildId, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: "",
      rarity: "COMMON",
      minLength: "10",
      maxLength: "30",
      baseValue: "10",
      weightMin: "",
      weightMax: "",
    });
    setModalOpen(true);
  };

  const openEdit = (fishEntry: EconomyFishDTO) => {
    setEditing(fishEntry);
    setForm({
      name: fishEntry.name,
      rarity: fishEntry.rarity,
      minLength: String(fishEntry.minLength),
      maxLength: String(fishEntry.maxLength),
      baseValue: String(fishEntry.baseValue),
      weightMin: fishEntry.weight?.min !== undefined ? String(fishEntry.weight.min) : "",
      weightMax: fishEntry.weight?.max !== undefined ? String(fishEntry.weight.max) : "",
    });
    setModalOpen(true);
  };

  const save = async () => {
    setBusy(true);
    const minLength = Number(form.minLength) || 1;
    const maxLength = Number(form.maxLength) || minLength + 1;
    const weight =
      form.weightMin !== "" && form.weightMax !== ""
        ? { min: Number(form.weightMin), max: Number(form.weightMax) }
        : null;
    const body = {
      name: form.name.trim(),
      rarity: form.rarity,
      minLength,
      maxLength: Math.max(maxLength, minLength),
      baseValue: Number(form.baseValue) || 0,
      weight,
    };
    try {
      if (editing) {
        await api.put(`/api/guilds/${guildId}/economy/fish/${editing.id}`, body);
      } else {
        await api.post(`/api/guilds/${guildId}/economy/fish`, body);
      }
      toast.success(editing ? "Pez actualizado" : "Pez creado");
      setModalOpen(false);
      void reload();
    } catch (err) {
      toast.error("No se pudo guardar el pez", String((err as Error).message));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (fishEntry: EconomyFishDTO) => {
    try {
      await api.del(`/api/guilds/${guildId}/economy/fish/${fishEntry.id}`);
      toast.success("Pez eliminado");
      void reload();
    } catch (err) {
      toast.error("No se pudo eliminar", String((err as Error).message));
    }
  };

  return (
    <div className="app-stack">
      <Card
        title="Catalogo de peces"
        subtitle="El minijuego /fishing pondera las capturas por la rareza de cada pez."
        actions={
          <Button variant="primary" onClick={openCreate}>
            Nuevo pez
          </Button>
        }
      >
        {!fish ? (
          <Spinner />
        ) : fish.length === 0 ? (
          <EmptyState
            title="Sin peces"
            description="Crea un pez o sembra el catalogo por defecto desde Configuracion."
          />
        ) : (
          <div className="app-stack">
            {fish.map((fishEntry) => (
              <div
                key={fishEntry.id}
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="app-row" style={{ gap: 8, flexWrap: "wrap" }}>
                    <p className="card-title" style={{ fontSize: 14 }}>
                      {fishEntry.name}
                    </p>
                    <span className="chip">{fishEntry.rarity}</span>
                  </div>
                  <p className="text-meta" style={{ fontSize: 12 }}>
                    {fishEntry.minLength}-{fishEntry.maxLength} cm · valor base{" "}
                    {fishEntry.baseValue}
                    {fishEntry.weight
                      ? ` · peso ${fishEntry.weight.min}-${fishEntry.weight.max}`
                      : ""}
                  </p>
                </div>
                <div className="app-row" style={{ gap: 8 }}>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(fishEntry)}>
                    Editar
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void remove(fishEntry)}
                  >
                    Eliminar
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Ultimas capturas"
        subtitle={catches === null ? "Cargando..." : catches.length === 0 ? "Sin capturas" : "Las 50 mas recientes"}
      >
        {catches === null ? (
          <Spinner />
        ) : catches.length === 0 ? (
          <EmptyState
            title="Sin capturas"
            description="Cuando los jugadores pesquen, sus capturas apareceran aca."
          />
        ) : (
          <div className="app-stack">
            {catches.map((catchEntry) => (
              <div
                key={catchEntry.id}
                className="app-row"
                style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
              >
                <div className="app-row" style={{ gap: 10, minWidth: 0 }}>
                  <DiscordUser
                    userId={catchEntry.userId}
                    name={null}
                    avatarUrl={null}
                    size="sm"
                    monoId={false}
                  />
                  <span className="card-title" style={{ fontSize: 14 }}>
                    {catchEntry.fishName}
                  </span>
                  <span className="chip">{catchEntry.rarity}</span>
                </div>
                <span className="text-meta" style={{ fontSize: 12 }}>
                  {catchEntry.length} cm
                  {catchEntry.weight !== null ? ` · ${catchEntry.weight} kg` : ""}
                  {catchEntry.soldFor !== null
                    ? ` · vendido ${catchEntry.soldFor}`
                    : " · conservado"}
                  {" · "}
                  {new Date(catchEntry.createdAt).toLocaleString("es")}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar ${editing.name}` : "Nuevo pez"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={busy}>
              Guardar
            </Button>
          </>
        }
      >
        <div className="app-stack">
          <div className="app-grid app-grid--2">
            <Field label="Nombre" required>
              <Input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                maxLength={64}
              />
            </Field>
            <Field label="Rareza">
              <Select
                className="select"
                value={form.rarity}
                onChange={(event) => setForm({ ...form, rarity: event.target.value })}
                aria-label="Rareza del pez"
              >
                {RARITIES.map((rarity) => (
                  <option key={rarity} value={rarity}>
                    {rarity}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="app-grid app-grid--4">
            <Field label="Largo minimo (cm)">
              <Input
                type="number"
                min={1}
                value={form.minLength}
                onChange={(event) => setForm({ ...form, minLength: event.target.value })}
              />
            </Field>
            <Field label="Largo maximo (cm)">
              <Input
                type="number"
                min={1}
                value={form.maxLength}
                onChange={(event) => setForm({ ...form, maxLength: event.target.value })}
              />
            </Field>
            <Field label="Valor base">
              <Input
                type="number"
                min={0}
                value={form.baseValue}
                onChange={(event) => setForm({ ...form, baseValue: event.target.value })}
              />
            </Field>
            <Field label="Peso minimo (kg)">
              <Input
                type="number"
                min={0}
                step="0.1"
                value={form.weightMin}
                onChange={(event) => setForm({ ...form, weightMin: event.target.value })}
              />
            </Field>
            <Field label="Peso maximo (kg)">
              <Input
                type="number"
                min={0}
                step="0.1"
                value={form.weightMax}
                onChange={(event) => setForm({ ...form, weightMax: event.target.value })}
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
