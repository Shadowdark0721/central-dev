interface ApiErrorBody {
  error?: string;
}

interface PreviewChannels {
  channels: Array<{ id: string; name: string; type: string; parentId?: string | null; parentName?: string | null }>;
  roles: Array<{ id: string; name: string; color: number; managed?: boolean }>;
}

function previewGuildId(): string {
  if (typeof window === "undefined") return "0";
  return window.location.pathname.match(/\/g\/(\d+)/)?.[1] ?? "123456789012345678";
}

function previewResources(): PreviewChannels {
  const guildId = previewGuildId();
  return {
    channels: [
      { id: "1111111", name: "General", type: "text", parentId: "1000000", parentName: "Texto" },
      { id: "1111112", name: "Bienvenidas", type: "text", parentId: "1000000", parentName: "Texto" },
      { id: "1111113", name: "Anuncios", type: "news", parentId: "1000000", parentName: "Texto" },
      { id: "1111114", name: "General", type: "voice", parentId: "1000001", parentName: "Voces" },
      { id: "1111115", name: "Sala 1", type: "voice", parentId: "1000001", parentName: "Voces" },
      { id: "1000000", name: "Texto", type: "category" },
      { id: "1000001", name: "Voces", type: "category" },
      { id: "1000002", name: "Tickets", type: "category" },
      { id: "1000003", name: "Staff", type: "category" },
      { id: "2000000", name: "abrir-ticket", type: "text", parentId: "1000002", parentName: "Tickets" },
      { id: "2000001", name: "cerrar-ticket", type: "text", parentId: "1000002", parentName: "Tickets" },
      { id: "2000002", name: "transcripciones", type: "text", parentId: "1000003", parentName: "Staff" },
      { id: "3000000", name: "logs", type: "forum" },
    ].map((c) => ({ ...c, position: 0 })),
    roles: [
      { id: "r-mod", name: "Moderador", color: 0xef4444 },
      { id: "r-admin", name: "Admin", color: 0xdc2626 },
      { id: "r-staff", name: "Staff", color: 0x16a34a },
      { id: "r-vip", name: "VIP", color: 0xeab308 },
      { id: "r-bot", name: "Central Dev", color: 0x6366f1, managed: true },
      { id: "r-youtube", name: "YouTube", color: 0xef4444, managed: true },
    ].map((r) => ({ ...r, position: 0 })),
  };
}

function isPreview(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("preview");
}

function previewJson(rawPath: string, method: string): unknown | undefined {
  if (!isPreview()) return undefined;
  const path = rawPath.split("?")[0] ?? rawPath;
  const guildId = previewGuildId();
  const r = previewResources();

  if (path === "/api/me") {
    return { sub: "0", username: "preview", avatar: null, guilds: [{ id: guildId, name: "Servidor de Prueba", icon: null, botReady: true, botCanManage: true }] };
  }
  const configMatch = path.match(/^\/api\/guilds\/([^/]+)\/config$/);
  if (configMatch) {
    return {
      guildId: configMatch[1]!,
      panelChannelId: "2000000",
      panelMessageId: "msg-1",
      ticketCategoryId: "1000002",
      transcriptChannelId: "2000002",
      adminRoleIds: ["r-mod", "r-admin"],
      staffRoleIds: ["r-staff"],
      closeRoleIds: ["r-mod"],
      announcementChannelId: "1111113",
      applicationRoleId: "r-staff",
      applicationQuestions: [
        { label: "Por que quieres ser staff?", placeholder: "Cuentanos tu motivacion", required: true, maxLength: 1024 },
        { label: "Cuanta experiencia tienes?", placeholder: "Anos o proyectos", required: true, maxLength: 1024 },
        { label: "Horario disponible", placeholder: null, required: false, maxLength: 256 },
      ],
      applicationAcceptImageUrl: "https://example.com/aceptado.png",
      applicationRejectImageUrl: "https://example.com/rechazado.png",
      applicationReviewRoleIds: ["r-mod"],
      applicationAnnounceRoleIds: ["r-admin"],
      welcomeMessage: "Bienvenido, un staff te atendera pronto.",
      closeMessage: "Tu ticket fue cerrado.",
    };
  }
  const applicationsMatch = path.match(/^\/api\/guilds\/[^/]+\/applications$/);
  if (applicationsMatch) {
    if (method === "POST" && path.endsWith("/announce")) {
      return { ok: true, total: 2, assigned: 2, dmSent: 2, announced: 2 };
    }
    if (method === "POST" && path.endsWith("/terminate")) {
      return { ok: true, total: 1, dmSent: 1 };
    }
    return {
      items: [
        {
          id: "app-1",
          guildId,
          ticketId: "t-1",
          userId: "111111111111111111",
          userName: "Alice",
          userAvatarUrl: null,
          reasonId: "re-app",
          reasonLabel: "Postulacion",
          answers: [
            { label: "Por que quieres ser staff?", answer: "Quiero ayudar a la comunidad y moderar los canales." },
            { label: "Cuanta experiencia tienes?", answer: "He moderado dos servidores durante un ano." },
          ],
          status: "PENDING",
          decidedById: null,
          decidedAt: null,
          announced: false,
          notified: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: "app-2",
          guildId,
          ticketId: "t-2",
          userId: "222222222222222222",
          userName: "Bob",
          userAvatarUrl: null,
          reasonId: "re-app",
          reasonLabel: "Postulacion",
          answers: [
            { label: "Por que quieres ser staff?", answer: "Me gusta el servidor y quiero colaborar." },
          ],
          status: "ACCEPTED",
          decidedById: "r-mod",
          decidedAt: new Date().toISOString(),
          announced: false,
          notified: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: "app-3",
          guildId,
          ticketId: "t-3",
          userId: "333333333333333333",
          userName: "Carol",
          userAvatarUrl: null,
          reasonId: "re-app",
          reasonLabel: "Postulacion",
          answers: [
            { label: "Por que quieres ser staff?", answer: "Sin experiencia previa." },
          ],
          status: "REJECTED",
          decidedById: "r-mod",
          decidedAt: new Date().toISOString(),
          announced: false,
          notified: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      total: 3,
    };
  }
  const applicationDecide = path.match(
    /^\/api\/guilds\/[^/]+\/applications\/[^/]+\/decide$/,
  );
  if (applicationDecide) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/resources$/)) {
    return r;
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/autorole$/)) {
    return { guildId, enabled: true, roleId: "r-staff" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reaction-messages$/)) {
    return [
      { id: "m-1", embedTitle: "Selecciona tus roles", channelId: "2000000" },
    ];
  }
  const entryDelete = path.match(/^\/api\/guilds\/[^/]+\/reaction-messages\/[^/]+\/entries\/[^/]+$/);
  if (entryDelete) {
    return {};
  }
  const entriesMatch = path.match(/^\/api\/guilds\/[^/]+\/reaction-messages\/[^/]+\/entries$/);
  if (entriesMatch) {
    if (method === "GET") {
      return [
        { id: "e-1", emoji: "1️⃣", roleId: "r-vip" },
        { id: "e-2", emoji: "2️⃣", roleId: "r-staff" },
      ];
    }
    return { id: "e-new", emoji: "1️⃣", roleId: "r-new" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/tickets\/summary$/)) {
    return {
      open: 7,
      claimed: 2,
      closed: 41,
      total: 50,
      byReason: [
        { reasonId: "re-1", label: "Soporte", emoji: "🛠", counter: 4, open: 3, numbers: [2, 3, 4] },
        { reasonId: "re-2", label: "Reporte", emoji: "🚨", counter: 2, open: 1, numbers: [1] },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/tickets$/)) {
    return {
      items: [
        {
          id: "t-1",
          number: 4,
          cycle: 1,
          guildId,
          channelId: "2000001",
          reasonId: "re-1",
          reason: "Soporte",
          openerId: "111111111111111111",
          openerName: "Alice",
          openerAvatarUrl: null,
          status: "OPEN",
          claimedById: null,
          closedById: null,
          closedAt: null,
          transcriptUrl: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: "t-2",
          number: 2,
          cycle: 1,
          guildId,
          channelId: "2000001",
          reasonId: "re-2",
          reason: "Reporte",
          openerId: "222222222222222222",
          openerName: "Bob",
          openerAvatarUrl: null,
          status: "CLAIMED",
          claimedById: "r-staff",
          closedById: null,
          closedAt: null,
          transcriptUrl: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: "t-3",
          number: 1,
          cycle: 1,
          guildId,
          channelId: "2000001",
          reasonId: "re-1",
          reason: "Soporte",
          openerId: "333333333333333333",
          openerName: "Carol",
          openerAvatarUrl: null,
          status: "CLOSED",
          claimedById: null,
          closedById: "r-mod",
          closedAt: new Date().toISOString(),
          transcriptUrl: "https://example.com/t-3.html",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      total: 3,
      page: 1,
      pageSize: 25,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/tickets\/[^/]+$/)) {
    return {
      id: "t-1",
      number: 4,
      cycle: 1,
      guildId,
      channelId: "2000001",
      reasonId: "re-1",
      reason: "Soporte",
      openerId: "111111111111111111",
      openerName: "Alice",
      openerAvatarUrl: null,
      status: "OPEN",
      claimedById: null,
      closedById: null,
      closedAt: null,
      transcriptUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [
        {
          id: "tm-1",
          authorId: "111111111111111111",
          authorName: "Alice",
          authorAvatarUrl: null,
          content: "Hola, tengo un problema",
          attachmentUrls: null,
          sentAt: new Date().toISOString(),
        },
        {
          id: "tm-2",
          authorId: "999999999999999999",
          authorName: "Staff",
          authorAvatarUrl: null,
          content: "Ya te ayudo",
          attachmentUrls: null,
          sentAt: new Date().toISOString(),
        },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/transcripts$/)) {
    return { items: [], total: 0 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reasons$/)) {
    return [
      { id: "re-1", label: "Soporte", emoji: "🛠", enabled: true, sortOrder: 0, description: "Ayuda general", roleId: "r-mod", categoryId: "1000002" },
      { id: "re-2", label: "Reporte", emoji: "🚨", enabled: true, sortOrder: 1, description: "Reportar jugador", roleId: "r-admin", categoryId: "1000002" },
    ];
  }
  return undefined;
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const mocked = previewJson(path, init?.method ?? "GET");
  if (mocked !== undefined) {
    return mocked as T;
  }

  const res = await fetch(path, {
    credentials: "include",
    headers: {
      ...(init?.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...init?.headers,
    },
    ...init,
  });

  if (res.status === 401 && !window.location.pathname.startsWith("/login")) {
    window.location.href = "/login";
    throw new Error("No autenticado");
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as ApiErrorBody;
    throw new Error(body.error ?? `Error ${res.status}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
