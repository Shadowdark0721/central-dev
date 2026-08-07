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
      { id: "1111117", name: "sugerir", type: "text", parentId: "1000004", parentName: "Sugerencias" },
      { id: "1111116", name: "sugerencias", type: "text", parentId: "1000004", parentName: "Sugerencias" },
      { id: "1111118", name: "revision-sugerencias", type: "text", parentId: "1000004", parentName: "Sugerencias" },
      { id: "1000004", name: "Sugerencias", type: "category" },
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
      { id: "r-junior", name: "Nivel Junior", color: 0x57f287 },
      { id: "r-mid", name: "Nivel Mid", color: 0x3498db },
      { id: "r-streak3", name: "Racha 3 dias", color: 0xe67e22 },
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
      welcomeServerMessage: "Bienvenido {userMention} a {server}!",
      closeMessage: "Tu ticket fue cerrado.",
      suggestionChannelId: "1111112",
      suggestionPanelChannelId: "1111117",
      suggestionPanelMessageId: "msg-sug",
      suggestionReviewChannelId: "1111118",
      suggestionDmEnabled: false,
      suggestionReviewEnabled: true,
      suggestionReviewRoleIds: ["r-mod", "r-admin"],
      moderationEnabled: true,
      moderationLogChannelId: "3000000",
      moderationDmEnabled: true,
      warnAutoMuteAt: 3,
      warnAutoBanAt: null,
      moderationRateLimits: { ban: 2, kick: 3, mute: 3, warn: 5 },
      banRoleIds: ["r-admin"],
      kickRoleIds: ["r-admin"],
      muteRoleIds: ["r-mod"],
      warnRoleIds: ["r-mod"],
      reviewEnabled: true,
      welcomeEnabled: true,
      welcomeChannelId: "1111112",
      goodbyeEnabled: false,
      goodbyeChannelId: null,
      goodbyeMessage: null,
      messageLogEnabled: true,
      messageLogChannelId: "3000000",
      messageLogIgnoreChannels: null,
      activityEnabled: true,
      activityAnnounceChannelId: "1111113",
      activityMinDailyMessages: 10,
      activityStreakTolerance: 1,
      activityIgnoreChannels: null,
      activityWeeklyEnabled: true,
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
  if (path.match(/^\/api\/guilds\/[^/]+\/autorole\/apply-all$/)) {
    return { ok: true, assigned: 12, bots: 3 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/autorole$/)) {
    return { guildId, enabled: true, roleId: "r-staff", applyToBots: true, botRoleId: "r-bot" };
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
  if (path.match(/^\/api\/guilds\/[^/]+\/suggestions\/leaderboard$/)) {
    return { items: [], total: 0 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/suggestions\/setup$/)) {
    return { ok: true, categoryId: "1000004", panelChannelId: "1111117", channelId: "1111116", reviewChannelId: "1111118", messageId: "msg-sug", categoryAction: "created", panelAction: "created", channelAction: "created", reviewChannelAction: "created", messageAction: "created" };
  }
  const suggestionDecide = path.match(/^\/api\/guilds\/[^/]+\/suggestions\/[^/]+\/decide$/);
  if (suggestionDecide) {
    return { id: "s-1", status: "APPROVED" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/suggestions$/)) {
    return {
      items: [
        { id: "s-3", guildId, authorId: "333333333333333333", authorName: "Carol", authorAvatarUrl: null, title: "Evento mensual de la comunidad", description: "Un evento mensual con premios para motivar la participacion.", status: "IN_REVIEW", upvotes: 0, downvotes: 0, decidedById: null, decidedAt: null, createdAt: new Date().toISOString() },
        { id: "s-1", guildId, authorId: "111111111111111111", authorName: "Alice", authorAvatarUrl: null, title: "Mas canales de voz", description: "Seria bueno tener salas de voz para trabajar en equipo.", status: "PENDING", upvotes: 12, downvotes: 2, decidedById: null, decidedAt: null, createdAt: new Date().toISOString() },
        { id: "s-2", guildId, authorId: "222222222222222222", authorName: "Bob", authorAvatarUrl: null, title: "Bot de actividad", description: "Roles por mensajes y rachas para motivar al server.", status: "APPROVED", upvotes: 21, downvotes: 1, decidedById: "r-mod", decidedAt: new Date().toISOString(), createdAt: new Date().toISOString() },
      ],
      total: 3,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/warnings$/)) {
    return {
      items: [
        { id: "w-1", guildId, userId: "111111111111111111", moderatorId: "999999999999999999", reason: "Spam de invitaciones", revokedAt: null, revokedById: null, createdAt: new Date().toISOString() },
      ],
      total: 1,
    };
  }
  const warnDelete = path.match(/^\/api\/guilds\/[^/]+\/warnings\/[^/]+$/);
  if (warnDelete && method === "DELETE") {
    return { id: "w-1", revokedAt: new Date().toISOString() };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/staff$/)) {
    return {
      items: [
        { staffId: "999999999999999999", ticketsAttended: 14, reviewCount: 6, average: 4.8, distribution: { "1": 0, "2": 0, "3": 0, "4": 2, "5": 4 }, recentReviews: [
          { id: "r-1", ticketId: "t-1", rating: 5, comment: "Atencion rapidisima y muy amable.", createdAt: new Date().toISOString() },
        ] },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity\/weekly$/)) {
    return { ok: true, announced: 1 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity\/recalc$/)) {
    return { ok: true };
  }
  const activityRole = path.match(/^\/api\/guilds\/[^/]+\/activity\/roles\/[^/]+$/);
  if (activityRole && (method === "PUT" || method === "DELETE")) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity\/roles$/)) {
    if (method === "POST") {
      return { id: "ar-new", guildId, roleId: "r-vip", roleName: null, roleColor: null, type: "MESSAGES", threshold: 250 };
    }
    return [
      { id: "ar-1", guildId, roleId: "r-junior", roleName: null, roleColor: null, type: "MESSAGES", threshold: 50 },
      { id: "ar-2", guildId, roleId: "r-mid", roleName: null, roleColor: null, type: "MESSAGES", threshold: 150 },
      { id: "ar-3", guildId, roleId: "r-streak3", roleName: null, roleColor: null, type: "STREAK", threshold: 3 },
    ];
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity\/setup$/)) {
    return { ok: true, created: ["Nivel Junior"], existing: ["Nivel Mid"], registered: 8, assigned: 3, announceChannelId: "1111113" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/audit$/)) {
    return {
      items: [
        { id: "a-1", guildId, actorId: "111111111111111111", action: "CONFIG_UPDATED", targetType: "GUILD", targetId: guildId, details: { fields: ["suggestionChannelId", "suggestionReviewEnabled", "moderationEnabled", "activityWeeklyEnabled"] }, createdAt: new Date().toISOString() },
        { id: "a-2", guildId, actorId: "999999999999999999", action: "MOD_WARN", targetType: "USER", targetId: "222222222222222222", details: { reason: "Spam de invitaciones" }, createdAt: new Date(Date.now() - 3600_000).toISOString() },
        { id: "a-3", guildId, actorId: "999999999999999999", action: "SUGGESTION_APPROVED", targetType: "SUGGESTION", targetId: "s-1", details: null, createdAt: new Date(Date.now() - 7200_000).toISOString() },
        { id: "a-4", guildId, actorId: null, action: "ACTIVITY_ROLE_ASSIGNED", targetType: "USER", targetId: "555555555555555555", details: { roleId: "r-junior", type: "MESSAGES", threshold: 50 }, createdAt: new Date(Date.now() - 86400_000).toISOString() },
        { id: "a-5", guildId, actorId: "111111111111111111", action: "ACTIVITY_WEEKLY_ANNOUNCED", targetType: "GUILD", targetId: guildId, details: null, createdAt: new Date(Date.now() - 172800_000).toISOString() },
        { id: "a-6", guildId, actorId: null, action: "ROLE_AUTO_ASSIGN_ALL", targetType: "GUILD", targetId: guildId, details: { assigned: 12, bots: 3 }, createdAt: new Date(Date.now() - 259200_000).toISOString() },
      ],
      total: 6,
      page: 1,
      pageSize: 20,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity\/streaks$/)) {
    return {
      items: [
        { userId: "222222222222222222", userName: null, userAvatarUrl: null, totalMessages: 180, currentStreak: 12, longestStreak: 21, rank: 1 },
        { userId: "111111111111111111", userName: null, userAvatarUrl: null, totalMessages: 520, currentStreak: 9, longestStreak: 14, rank: 2 },
        { userId: "333333333333333333", userName: null, userAvatarUrl: null, totalMessages: 190, currentStreak: 3, longestStreak: 6, rank: 3 },
      ],
      total: 3,
    };
  }
  const activityProfile = path.match(/^\/api\/guilds\/[^/]+\/activity\/[^/]+$/);
  if (activityProfile) {
    return { userId: "111111111111111111", userName: null, userAvatarUrl: null, totalMessages: 520, currentStreak: 9, longestStreak: 14, lastActiveDay: new Date().toISOString().slice(0, 10), nextMessagesRole: 1000, nextStreakRole: 14, messagesRoles: [
      { roleId: "r-junior", threshold: 50, reached: true },
      { roleId: "r-mid", threshold: 150, reached: true },
      { roleId: "r-senior", threshold: 500, reached: true },
      { roleId: "r-legend", threshold: 1000, reached: false },
    ], streakRoles: [
      { roleId: "r-streak3", threshold: 3, reached: true },
      { roleId: "r-streak7", threshold: 7, reached: true },
      { roleId: "r-streak14", threshold: 14, reached: false },
    ] };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity$/)) {
    return {
      items: [
        { userId: "111111111111111111", userName: null, userAvatarUrl: null, totalMessages: 520, currentStreak: 9, longestStreak: 14, rank: 1 },
        { userId: "222222222222222222", userName: null, userAvatarUrl: null, totalMessages: 310, currentStreak: 5, longestStreak: 9, rank: 2 },
        { userId: "333333333333333333", userName: null, userAvatarUrl: null, totalMessages: 190, currentStreak: 3, longestStreak: 6, rank: 3 },
      ],
      total: 3,
    };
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
