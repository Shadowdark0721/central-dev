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
      applicationsOpen: true,
      middlemanApplicationsOpen: true,
      middlemanApplicationRoleId: "r-middleman",
      middlemanApplicationReviewRoleIds: ["r-mod"],
      middlemanApplicationAnnounceRoleIds: ["r-admin"],
      welcomeMessage: "Bienvenido, un staff te atendera pronto.",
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
      welcomeServerMessage: "Bienvenido {userMention} a {server}!",
      welcomeIgnoreBots: true,
      welcomeStyle: "EMBED",
      welcomeEmbed: {
        color: "#5865F2",
        authorName: "",
        authorIconUrl: "",
        authorUrl: "",
        title: "Bienvenido, {{username}}!",
        titleUrl: "",
        description: "Disfruta tu estadia en {{server}}. Ya somos {{members}} miembros.",
        thumbnailUrl: "",
        imageUrl: "",
        fields: [],
        footerText: "",
        footerIconUrl: "",
        timestamp: true,
      },
      welcomeCard: {
        showAvatar: true,
        avatarBorderColor: "#5865F2",
        avatarBorderWidth: 3,
        avatarSize: 128,
        font: "POPPINS",
        textColor: "#ffffff",
        backgroundColor: "#000000",
        backgroundImageUrl: "",
        overlayColor: "#000000",
        overlayOpacity: 40,
        title: "WELCOME",
        subtitle: "Gracias por unirte a {{server}}",
        showUsernameLine: true,
        width: 800,
        height: 450,
      },
      goodbyeEnabled: false,
      goodbyeChannelId: null,
      goodbyeMessage: null,
      goodbyeIgnoreBots: true,
      goodbyeStyle: "TEXT",
      goodbyeEmbed: {
        color: "#5865F2",
        authorName: "",
        authorIconUrl: "",
        authorUrl: "",
        title: "",
        titleUrl: "",
        description: "",
        thumbnailUrl: "",
        imageUrl: "",
        fields: [],
        footerText: "",
        footerIconUrl: "",
        timestamp: false,
      },
      goodbyeCard: {
        showAvatar: true,
        avatarBorderColor: "#5865F2",
        avatarBorderWidth: 3,
        avatarSize: 128,
        font: "POPPINS",
        textColor: "#ffffff",
        backgroundColor: "#000000",
        backgroundImageUrl: "",
        overlayColor: "#000000",
        overlayOpacity: 40,
        title: "ADIOS",
        subtitle: "",
        showUsernameLine: true,
        width: 800,
        height: 450,
      },
      boostEnabled: true,
      boostChannelId: "1111113",
      boostMessage: null,
      boostIgnoreBots: true,
      boostStyle: "CARD",
      boostEmbed: {
        color: "#f47fff",
        authorName: "",
        authorIconUrl: "",
        authorUrl: "",
        title: "",
        titleUrl: "",
        description: "",
        thumbnailUrl: "",
        imageUrl: "",
        fields: [],
        footerText: "",
        footerIconUrl: "",
        timestamp: false,
      },
      boostCard: {
        showAvatar: true,
        avatarBorderColor: "#f47fff",
        avatarBorderWidth: 3,
        avatarSize: 128,
        font: "IMPACT",
        textColor: "#ffffff",
        backgroundColor: "#000000",
        backgroundImageUrl: "",
        overlayColor: "#000000",
        overlayOpacity: 50,
        title: "BOOST",
        subtitle: "Gracias por apoyar a {{server}}",
        showUsernameLine: true,
        width: 800,
        height: 450,
      },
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
  if (path.match(/^\/api\/guilds\/[^/]+\/ticket-blacklist$/)) {
    if (method === "POST") {
      return {
        id: "tbl-new",
        guildId,
        userId: "111111111111111111",
        reason: "Abuso",
        addedById: "999999999999999999",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        user: { username: "Alice", avatar: null },
        addedBy: { username: "Mod", avatar: null },
      };
    }
    return {
      items: [
        {
          id: "tbl-1",
          guildId,
          userId: "111111111111111111",
          reason: "Spam de tickets",
          addedById: "999999999999999999",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          user: { username: "Alice", avatar: null },
          addedBy: { username: "Mod", avatar: null },
        },
      ],
      total: 1,
    };
  }
  if (
    path.match(/^\/api\/guilds\/[^/]+\/ticket-blacklist\/[^/]+$/) &&
    method === "DELETE"
  ) {
    return { ok: true };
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
      return { id: "ar-new", guildId, roleId: "r-vip", roleName: null, roleColor: null, type: "MESSAGES", threshold: 8000 };
    }
    return [
      { id: "ar-1", guildId, roleId: "r-novato", roleName: null, roleColor: null, type: "MESSAGES", threshold: 250 },
      { id: "ar-2", guildId, roleId: "r-activo", roleName: null, roleColor: null, type: "MESSAGES", threshold: 1000 },
      { id: "ar-3", guildId, roleId: "r-chispa", roleName: null, roleColor: null, type: "STREAK", threshold: 3 },
    ];
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/activity\/setup$/)) {
    return { ok: true, created: ["Nivel Novato"], existing: ["Nivel Activo"], registered: 12, assigned: 3, announceChannelId: "1111113" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/audit$/)) {
    return {
      items: [
        { id: "a-1", guildId, actorId: "111111111111111111", actorName: "Alice", actorAvatarUrl: null, action: "CONFIG_UPDATED", targetType: "GUILD", targetId: guildId, targetLabel: null, targetName: null, targetAvatarUrl: null, details: { fields: ["suggestionChannelId", "suggestionReviewEnabled", "moderationEnabled", "activityWeeklyEnabled"] }, createdAt: new Date().toISOString() },
        { id: "a-2", guildId, actorId: "999999999999999999", actorName: "Mod Bot", actorAvatarUrl: null, action: "MOD_WARN", targetType: "USER", targetId: "222222222222222222", targetLabel: "Bob", targetName: "Bob", targetAvatarUrl: null, details: { reason: "Spam de invitaciones" }, createdAt: new Date(Date.now() - 3600_000).toISOString() },
        { id: "a-3", guildId, actorId: "999999999999999999", actorName: "Mod Bot", actorAvatarUrl: null, action: "SUGGESTION_APPROVED", targetType: "SUGGESTION", targetId: "s-1", targetLabel: "Mas canales de voz", targetName: null, targetAvatarUrl: null, details: { title: "Mas canales de voz", authorId: "111111111111111111", authorName: "Alice" }, createdAt: new Date(Date.now() - 7200_000).toISOString() },
        { id: "a-7", guildId, actorId: "999999999999999999", actorName: "Mod Bot", actorAvatarUrl: null, action: "SUGGESTION_REJECTED", targetType: "SUGGESTION", targetId: "s-2", targetLabel: "Bot de actividad", targetName: null, targetAvatarUrl: null, details: { title: "Bot de actividad", authorId: "222222222222222222", authorName: "Bob" }, createdAt: new Date(Date.now() - 5400_000).toISOString() },
        { id: "a-4", guildId, actorId: null, actorName: null, actorAvatarUrl: null, action: "ACTIVITY_ROLE_ASSIGNED", targetType: "USER", targetId: "555555555555555555", targetLabel: "Carol", targetName: "Carol", targetAvatarUrl: null, details: { roleId: "r-novato", type: "MESSAGES", threshold: 250 }, createdAt: new Date(Date.now() - 86400_000).toISOString() },
        { id: "a-5", guildId, actorId: "111111111111111111", actorName: "Alice", actorAvatarUrl: null, action: "ACTIVITY_WEEKLY_ANNOUNCED", targetType: "GUILD", targetId: guildId, targetLabel: null, targetName: null, targetAvatarUrl: null, details: null, createdAt: new Date(Date.now() - 172800_000).toISOString() },
        { id: "a-6", guildId, actorId: null, actorName: null, actorAvatarUrl: null, action: "ROLE_AUTO_ASSIGN_ALL", targetType: "GUILD", targetId: guildId, targetLabel: null, targetName: null, targetAvatarUrl: null, details: { assigned: 12, bots: 3 }, createdAt: new Date(Date.now() - 259200_000).toISOString() },
        { id: "a-8", guildId, actorId: "111111111111111111", actorName: "Alice", actorAvatarUrl: null, action: "TICKET_CLOSED", targetType: "TICKET", targetId: "t-1", targetLabel: "Soporte #12", targetName: null, targetAvatarUrl: null, details: null, createdAt: new Date(Date.now() - 300_000).toISOString() },
      ],
      total: 8,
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
    return { userId: "111111111111111111", userName: null, userAvatarUrl: null, totalMessages: 4200, currentStreak: 9, longestStreak: 14, lastActiveDay: new Date().toISOString().slice(0, 10), nextMessagesRole: 8000, nextStreakRole: 14, messagesRoles: [
      { roleId: "r-novato", threshold: 250, reached: true },
      { roleId: "r-activo", threshold: 1000, reached: true },
      { roleId: "r-veterano", threshold: 3500, reached: true },
      { roleId: "r-elite", threshold: 8000, reached: false },
      { roleId: "r-maestro", threshold: 18000, reached: false },
    ], streakRoles: [
      { roleId: "r-chispa", threshold: 3, reached: true },
      { roleId: "r-llama", threshold: 7, reached: true },
      { roleId: "r-inferno", threshold: 14, reached: false },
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
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/config$/)) {
    return {
      guildId,
      currencyName: "monedas",
      currencyEmoji: null,
      gemName: "gemas",
      gemEmoji: null,
      dailyCoins: 250,
      dailyStreakBonus: 50,
      workCooldownMs: 3600000,
      workMin: 50,
      workMax: 250,
      startingBalance: 100,
      startingGems: 0,
      transferTaxPercent: 2,
      maxWallet: 1000000,
      maxBank: 5000000,
      leaderboardPeriod: "WEEKLY",
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/leaderboard$/)) {
    return {
      items: [
        { userId: "111111111111111111", total: 5200 },
        { userId: "222222222222222222", total: 3100 },
        { userId: "333333333333333333", total: 940 },
      ],
      total: 3,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/transactions$/)) {
    return {
      items: [
        { id: "tx-1", guildId, userId: "111111111111111111", type: "DAILY", currency: "COINS", amount: 250, balanceAfter: 1250, meta: null, createdAt: new Date().toISOString() },
        { id: "tx-2", guildId, userId: "111111111111111111", type: "GAME_WIN", currency: "COINS", amount: 480, balanceAfter: 1000, meta: { game: "CRASH" }, createdAt: new Date(Date.now() - 3600_000).toISOString() },
        { id: "tx-3", guildId, userId: "222222222222222222", type: "SHOP_BUY", currency: "COINS", amount: -350, balanceAfter: 650, meta: { item: "Llave de cofre" }, createdAt: new Date(Date.now() - 7200_000).toISOString() },
      ],
      total: 3,
      page: 1,
      pageSize: 25,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/items$/)) {
    if (method === "POST") {
      return { id: "item-new", guildId, name: "Item nuevo", description: null, priceCoins: 100, priceGems: 0, sellPrice: 0, rarity: "COMMON", category: "CONSUMABLE", roleId: null, effect: null, stock: null, maxOwned: 1, enabled: true };
    }
    return [
      { id: "item-1", guildId, name: "Pocion de suerte", description: "Sube tu suerte en los minijuegos por 30 minutos.", priceCoins: 500, priceGems: 0, sellPrice: 200, rarity: "UNCOMMON", category: "BOOSTER", roleId: null, effect: { type: "LUCK_BOOST", value: 20, durationMs: 1800000 }, stock: null, maxOwned: 5, enabled: true },
      { id: "item-2", guildId, name: "Llave de cofre", description: "Abre un cofre del dungeon o del inventario.", priceCoins: 350, priceGems: 0, sellPrice: 120, rarity: "COMMON", category: "CONSUMABLE", roleId: null, effect: null, stock: null, maxOwned: 10, enabled: true },
      { id: "item-3", guildId, name: "Rol VIP", description: "Acceso a la zona VIP del servidor.", priceCoins: 50000, priceGems: 0, sellPrice: 0, rarity: "EPIC", category: "ROLE", roleId: "r-vip", effect: null, stock: null, maxOwned: 1, enabled: true },
    ];
  }
  const economyItem = path.match(/^\/api\/guilds\/[^/]+\/economy\/items\/[^/]+$/);
  if (economyItem && (method === "PUT" || method === "DELETE")) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/games$/)) {
    return [
      { id: "g-1", guildId, game: "CRASH", enabled: true, minBet: 10, maxBet: 10000, houseEdgePercent: 3 },
      { id: "g-2", guildId, game: "MINES", enabled: true, minBet: 10, maxBet: 10000, houseEdgePercent: 5 },
      { id: "g-3", guildId, game: "FISHING", enabled: true, minBet: 10, maxBet: 10000, houseEdgePercent: 0 },
      { id: "g-4", guildId, game: "DUNGEON", enabled: true, minBet: 10, maxBet: 10000, houseEdgePercent: 0 },
    ];
  }
  const economyGame = path.match(/^\/api\/guilds\/[^/]+\/economy\/games\/([^/]+)$/);
  if (economyGame && method === "PUT") {
    return { id: "g-x", guildId, game: economyGame[1], enabled: true, minBet: 10, maxBet: 10000, houseEdgePercent: 3 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/jobs$/)) {
    if (method === "POST") {
      return { id: "job-new", guildId, name: "Trabajo nuevo", minPay: 50, maxPay: 120, minLevel: 1, cooldownMs: 3600000, enabled: true };
    }
    return [
      { id: "job-1", guildId, name: "Limpiar canales", minPay: 50, maxPay: 120, minLevel: 1, cooldownMs: 3600000, enabled: true },
      { id: "job-2", guildId, name: "Programar scripts", minPay: 120, maxPay: 260, minLevel: 4, cooldownMs: 3600000, enabled: true },
    ];
  }
  const economyJob = path.match(/^\/api\/guilds\/[^/]+\/economy\/jobs\/[^/]+$/);
  if (economyJob && (method === "PUT" || method === "DELETE")) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/businesses$/)) {
    return {
      definitions: [
        { id: "b-1", guildId, name: "Puesto de limonada", baseCost: 500, basePayout: 40, payoutIntervalMs: 3600000, maxLevel: 5, enabled: true },
        { id: "b-2", guildId, name: "Cafeteria", baseCost: 3000, basePayout: 200, payoutIntervalMs: 3600000, maxLevel: 5, enabled: true },
      ],
      owned: [
        { id: "bo-1", guildId, ownerId: "ec-1", definitionId: "b-1", level: 2, lastPayoutAt: new Date().toISOString(), nextPayoutAt: new Date(Date.now() + 1800_000).toISOString(), createdAt: new Date().toISOString(), definition: { id: "b-1", guildId, name: "Puesto de limonada", baseCost: 500, basePayout: 40, payoutIntervalMs: 3600000, maxLevel: 5, enabled: true } },
      ],
    };
  }
  if (path.match(/\/economy\/businesses\/[^/]+\/(buy|upgrade)$/)) {
    return { ok: true, message: "Negocio comprado" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/fish\/catches$/)) {
    return [
      { id: "fc-1", guildId, userId: "ec-1", fishId: "fish-1", length: 42, weight: 1.2, soldFor: 25, createdAt: new Date().toISOString(), fish: { id: "fish-1", guildId, name: "Pez Gato", rarity: "UNCOMMON", minLength: 30, maxLength: 90, baseValue: 25, weight: { min: 1, max: 8 }, enabled: true } },
    ];
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/fish$/)) {
    if (method === "POST") {
      return { id: "fish-new", guildId, name: "Pez nuevo", rarity: "COMMON", minLength: 10, maxLength: 20, baseValue: 10, weight: { min: 0.1, max: 0.5 }, enabled: true };
    }
    return [
      { id: "fish-1", guildId, name: "Sardina", rarity: "COMMON", minLength: 10, maxLength: 22, baseValue: 8, weight: { min: 0.1, max: 0.3 }, enabled: true },
      { id: "fish-2", guildId, name: "Salmon", rarity: "RARE", minLength: 50, maxLength: 100, baseValue: 60, weight: { min: 2, max: 10 }, enabled: true },
      { id: "fish-3", guildId, name: "Tiburon Blanco", rarity: "MYTHIC", minLength: 250, maxLength: 600, baseValue: 1000, weight: { min: 300, max: 1100 }, enabled: true },
    ];
  }
  const economyFish = path.match(/^\/api\/guilds\/[^/]+\/economy\/fish\/[^/]+$/);
  if (economyFish && (method === "PUT" || method === "DELETE")) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/trivia\/questions$/)) {
    if (method === "POST") {
      return { id: "q-new", guildId, question: "Pregunta nueva", options: [{ index: 0, text: "A" }, { index: 1, text: "B" }], answerIndex: 0, category: "General", difficulty: "MEDIUM", reward: 50, enabled: true };
    }
    return [
      { id: "q-1", guildId, question: "Cual es el planeta mas grande del sistema solar?", options: [{ index: 0, text: "Tierra" }, { index: 1, text: "Marte" }, { index: 2, text: "Jupiter" }, { index: 3, text: "Saturno" }], answerIndex: 2, category: "Ciencia", difficulty: "EASY", reward: 50, enabled: true },
      { id: "q-2", guildId, question: "Que lenguaje creo Guido van Rossum?", options: [{ index: 0, text: "Java" }, { index: 1, text: "Python" }, { index: 2, text: "Ruby" }, { index: 3, text: "Go" }], answerIndex: 1, category: "Programacion", difficulty: "MEDIUM", reward: 70, enabled: true },
    ];
  }
  const economyTrivia = path.match(/^\/api\/guilds\/[^/]+\/economy\/trivia\/questions\/[^/]+$/);
  if (economyTrivia && (method === "PUT" || method === "DELETE")) {
    return { ok: true };
  }
  const economyPlayer = path.match(/^\/api\/guilds\/[^/]+\/economy\/players\/([^/]+)$/);
  if (economyPlayer) {
    return {
      config: { guildId, currencyName: "monedas", gemName: "gemas" },
      user: { id: "ec-1", userId: economyPlayer[1], wallet: 1200, bank: 500, gems: 3, totalEarned: 4200, totalSpent: 2500, totalWagered: 800, totalWon: 600, dailyStreak: 4, level: 3, dungeonLevel: 2 },
      netWorth: 1700,
      inventory: [
        { itemId: "item-2", name: "Llave de cofre", rarity: "COMMON", category: "CONSUMABLE", quantity: 2 },
      ],
      transactions: [
        { id: "tx-1", guildId, userId: economyPlayer[1], type: "DAILY", currency: "COINS", amount: 250, balanceAfter: 1200, meta: null, createdAt: new Date().toISOString() },
      ],
    };
  }
  const economyAdjust = path.match(/^\/api\/guilds\/[^/]+\/economy\/players\/[^/]+\/(adjust|reset)$/);
  if (economyAdjust) {
    return { ok: true, balance: 1200 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/economy\/seed$/)) {
    return { ok: true, games: 10, jobs: 6, businesses: 5, fish: 10, items: 4, trivia: 10 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/giveaways$/)) {
    if (method === "POST") {
      return { ok: true, id: "g-new" };
    }
    return {
      items: [
        { id: "g-1", guildId, channelId: "1111111", messageId: "msg-1", prizeType: "COINS", prizeValue: 500, prizeRoleId: null, winners: 2, endsAt: new Date(Date.now() + 3_600_000).toISOString(), status: "ACTIVE", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), entries: [{ id: "e-1", userId: "111111111111111111", createdAt: new Date().toISOString() }] },
        { id: "g-2", guildId, channelId: "1111111", messageId: "msg-2", prizeType: "ROLE", prizeValue: null, prizeRoleId: "r-vip", winners: 1, endsAt: new Date(Date.now() - 86_400_000).toISOString(), status: "DRAWN", createdAt: new Date(Date.now() - 86_400_000).toISOString(), updatedAt: new Date().toISOString(), entries: [] },
      ],
    };
  }
  const giveawayAction = path.match(/^\/api\/guilds\/[^/]+\/giveaways\/[^/]+\/(cancel|reroll)$/);
  if (giveawayAction) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/quests\/today/)) {
    return {
      items: [
        { id: "q-1", guildId, date: "2026-08-07", type: "MESSAGES", target: 30, rewardCoins: 300, rewardGems: 5, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), progress: 12, claimed: false },
        { id: "q-2", guildId, date: "2026-08-07", type: "GAMES_PLAYED", target: 3, rewardCoins: 200, rewardGems: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), progress: 3, claimed: false },
        { id: "q-3", guildId, date: "2026-08-07", type: "WORK", target: 2, rewardCoins: 150, rewardGems: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), progress: 2, claimed: true },
      ],
    };
  }
  const questClaim = path.match(/^\/api\/guilds\/[^/]+\/quests\/[^/]+\/claim$/);
  if (questClaim) {
    return { ok: true, message: "Mision completada, recompensa entregada." };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/achievements/)) {
    return {
      total: 10,
      unlocked: 3,
      achievements: [
        { id: "a-1", guildId, key: "first_message", name: "Primer paso", description: "Escribi tu primer mensaje en el servidor.", emoji: null, rewardCoins: 100, rewardGems: 0, createdAt: new Date().toISOString(), unlocked: true, unlockedAt: new Date().toISOString() },
        { id: "a-2", guildId, key: "messages_100", name: "Boca llena", description: "Acumula 100 mensajes.", emoji: null, rewardCoins: 250, rewardGems: 5, createdAt: new Date().toISOString(), unlocked: true, unlockedAt: new Date().toISOString() },
        { id: "a-3", guildId, key: "streak_7", name: "Racha semanal", description: "Activo 7 dias seguidos.", emoji: null, rewardCoins: 500, rewardGems: 15, createdAt: new Date().toISOString(), unlocked: true, unlockedAt: new Date().toISOString() },
        { id: "a-4", guildId, key: "rich_500k", name: "Titulo del casino", description: "Supera las 500.000 monedas.", emoji: null, rewardCoins: 0, rewardGems: 150, createdAt: new Date().toISOString(), unlocked: false, unlockedAt: null },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/backups\/schedules$/)) {
    if (method === "POST") {
      return { ok: true, id: "s-new" };
    }
    return {
      items: [
        { id: "s-1", guildId, cron: "0 6 * * *", components: ["roles", "channels", "perms", "config"], keepLast: 5, lastRunAt: new Date().toISOString(), enabled: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/backups\/schedules\/[^/]+\/run$/)) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/backups\/schedules\/[^/]+$/)) {
    return {};
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/backups\/[^/]+\/restore$/)) {
    return { ok: true, createdRoles: 8, createdChannels: 12, messagesRestored: 0 };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/backups\/[^/]+\/clone$/)) {
    return { ok: true };
  }
  const backupItem = path.match(/^\/api\/guilds\/[^/]+\/backups\/[^/]+$/);
  if (backupItem && method === "DELETE") {
    return {};
  }
  const accessList = path.match(/^\/api\/guilds\/[^/]+\/access$/);
  if (accessList && method === "GET") {
    return {
      items: [
        { userId: "111111111111111111", username: "Alice", avatar: null, level: "VIEW", createdAt: new Date().toISOString() },
        { userId: "222222222222222222", username: "Bob", avatar: null, level: "FULL", createdAt: new Date().toISOString() },
      ],
    };
  }
  if ((accessList && method === "PUT") || path.match(/^\/api\/guilds\/[^/]+\/access\/[^/]+$/)) {
    return { ok: true };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/backups$/)) {
    if (method === "POST") {
      return { ok: true, backupId: "b-new" };
    }
    return {
      items: [
        { id: "b-1", guildId, label: "Antes del evento", components: ["roles", "channels", "perms", "config"], includeMessages: true, iconContentType: null, sizeBytes: 1536, createdAt: new Date().toISOString(), assets: [{ kind: "EMOJI", name: "logo.png", sizeBytes: 1024 }] },
        { id: "b-2", guildId, label: null, components: ["config"], includeMessages: false, iconContentType: null, sizeBytes: 512, createdAt: new Date(Date.now() - 86_400_000).toISOString(), assets: [] },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/messages\/preview$/)) {
    return {
      ok: false,
      error:
        "Estas en modo ?preview del dashboard: no hay Discord real, no se envia nada.",
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/messages\/card-preview$/)) {
    return {
      dataUrl: null,
      error: "Modo ?preview: sin render PNG real.",
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/assets$/)) {
    return { url: "https://example.com/guilds/" + guildId + "/asset.png" };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reputation\/settings$/)) {
    return {
      guildId,
      enabled: true,
      networkEnabled: false,
      alertOnTicket: true,
      logChannelId: "2000002",
      roleIds: ["r-mod"],
      reviewRoleIds: ["r-admin"],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reputation\/lookup/)) {
    return {
      items: [
        { id: "444444444444444444", username: "Cliente Ejemplo", avatar: null },
        { id: "555555555555555555", username: "Developer Ejemplo", avatar: null },
      ],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reputation\/profile\/[^/]+$/)) {
    const userId = path.split("/").pop() ?? "444444444444444444";
    return {
      userId,
      scope: "guild",
      score: 62,
      tier: "NEUTRO",
      tierLabel: "Neutro",
      hasData: true,
      positivePoints: 24,
      negativePoints: 12,
      counts: { blacklist: 1, watchlist: 0, scam: 0, revoked: 1, pending: 0 },
      user: { username: "Cliente Ejemplo", avatar: null },
      entries: [
        {
          id: "e-1",
          guildId,
          guildName: "Servidor de Prueba",
          userId,
          kind: "BLACKLIST",
          status: "ACTIVE",
          severity: "MEDIUM",
          reason: "No pago una comision acordada de 250 robux",
          publicSummary: "No cumplio con el pago acordado",
          internalNote: "Confirmado con capturas del chat",
          tags: ["no-pago"],
          addedById: "000000000000000000",
          addedBy: { username: "Admin", avatar: null },
          reviewedById: null,
          reviewedAt: null,
          expiresAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          evidence: [
            { id: "ev-1", kind: "LINK", label: "Captura del chat", url: "https://example.com/captura.png", content: null, addedById: null, createdAt: new Date().toISOString() },
          ],
        },
      ],
      vouches: [
        { id: "v-1", guildId, guildName: "Servidor de Prueba", fromUserId: "555555555555555555", fromUser: { username: "Developer Ejemplo", avatar: null }, toUserId: userId, ticketId: null, rating: 5, comment: "Entrego todo a tiempo", source: "DISCORD", revokedAt: null, createdAt: new Date().toISOString() },
      ],
      vouchSummary: { total: 4, average: 4.5, distribution: { "1": 0, "2": 0, "3": 0, "4": 2, "5": 2 } },
      reviewSummary: { total: 3, average: 4, distribution: { "1": 0, "2": 0, "3": 1, "4": 1, "5": 1 } },
      sanctions: { warnings: 2, activeWarnings: 1, ticketsOpened: 7, ticketsAttended: 0, messages: 320 },
      communities: [{ id: guildId, name: "Servidor de Prueba", entries: 1 }],
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reputation\/entries$/)) {
    if (method === "POST") {
      return { id: "e-new" };
    }
    return {
      items: [
        {
          id: "e-1",
          guildId,
          guildName: "Servidor de Prueba",
          userId: "444444444444444444",
          kind: "BLACKLIST",
          status: "ACTIVE",
          severity: "HIGH",
          reason: "No pago una comision de 250 robux",
          publicSummary: "No cumplio con el pago acordado",
          internalNote: null,
          tags: ["no-pago", "estafa"],
          addedById: "000000000000000000",
          addedBy: { username: "Admin", avatar: null },
          reviewedById: null,
          reviewedAt: null,
          expiresAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          evidence: [],
        },
        {
          id: "e-2",
          guildId,
          guildName: "Servidor de Prueba",
          userId: "666666666666666666",
          kind: "SCAM",
          status: "PENDING",
          severity: "CRITICAL",
          reason: "Reporte de estafa con multicuenta",
          publicSummary: null,
          internalNote: null,
          tags: ["multicuenta"],
          addedById: "000000000000000000",
          addedBy: null,
          reviewedById: null,
          reviewedAt: null,
          expiresAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          evidence: [],
        },
      ],
      total: 2,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reputation\/vouches$/)) {
    if (method === "POST") {
      return { id: "v-new" };
    }
    return {
      items: [
        { id: "v-1", guildId, guildName: "Servidor de Prueba", fromUserId: "555555555555555555", fromUser: { username: "Developer Ejemplo", avatar: null }, toUserId: "444444444444444444", ticketId: null, rating: 5, comment: "Entrego todo a tiempo", source: "DISCORD", revokedAt: null, createdAt: new Date().toISOString() },
        { id: "v-2", guildId, guildName: "Servidor de Prueba", fromUserId: "777777777777777777", fromUser: { username: "Otro cliente", avatar: null }, toUserId: "444444444444444444", ticketId: null, rating: 4, comment: null, source: "DASHBOARD", revokedAt: null, createdAt: new Date().toISOString() },
      ],
      total: 2,
    };
  }
  if (path.match(/^\/api\/guilds\/[^/]+\/reputation\/leaderboard$/)) {
    return {
      items: [
        { userId: "555555555555555555", userName: "Developer Ejemplo", userAvatarUrl: null, vouchCount: 12, average: 4.8, score: 88, tier: "EXCELENTE", rank: 1 },
        { userId: "444444444444444444", userName: "Cliente Ejemplo", userAvatarUrl: null, vouchCount: 4, average: 4.5, score: 62, tier: "NEUTRO", rank: 2 },
      ],
    };
  }
  if (path.match(/^\/api\/reputation\/[^/]+$/)) {
    const userId = decodeURIComponent(path.split("/").pop() ?? "444444444444444444");
    return {
      userId,
      user: { username: "Cliente Ejemplo", avatar: null },
      score: 62,
      tier: "NEUTRO",
      tierLabel: "Neutro",
      hasData: true,
      counts: { blacklist: 1, watchlist: 0, scam: 0, revoked: 0, pending: 0 },
      vouchSummary: { total: 4, average: 4.5, distribution: { "1": 0, "2": 0, "3": 0, "4": 2, "5": 2 } },
      reviewSummary: { total: 3, average: 4, distribution: { "1": 0, "2": 0, "3": 1, "4": 1, "5": 1 } },
      communities: [{ id: guildId, name: "Servidor de Prueba", entries: 1 }],
      entries: [
        { id: "e-1", kind: "BLACKLIST", severity: "HIGH", summary: "No cumplio con el pago acordado", tags: ["no-pago"], evidence: [{ kind: "LINK", label: "Captura", url: "https://example.com/captura.png" }], createdAt: new Date().toISOString(), guildId, guildName: "Servidor de Prueba" },
      ],
      vouches: [
        { id: "v-1", rating: 5, comment: "Entrego todo a tiempo", createdAt: new Date().toISOString(), guildId, guildName: "Servidor de Prueba", fromUserId: "555555555555555555" },
      ],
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
    const next = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/login?next=${encodeURIComponent(next)}`;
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
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: async <T>(
    path: string,
    file: Blob | File,
    filename: string,
  ): Promise<T> => {
    const mocked = previewJson(path, "POST");
    if (mocked !== undefined) {
      return mocked as T;
    }
    const form = new FormData();
    form.append("file", file, filename);
    const res = await fetch(path, {
      method: "POST",
      credentials: "include",
      body: form,
    });
    if (res.status === 401 && !window.location.pathname.startsWith("/login")) {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/login?next=${encodeURIComponent(next)}`;
      throw new Error("No autenticado");
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as ApiErrorBody;
      throw new Error(body.error ?? `Error ${res.status}`);
    }
    return (await res.json()) as T;
  },
};
