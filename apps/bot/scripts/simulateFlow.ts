process.env.DATABASE_URL = "file:./sim-flow.db";

const { prisma } = await import("@central-dev/db");
const { TranscriptService } = await import(
  "../src/modules/tickets/TranscriptService.js"
);
const {
  setupService,
  ticketService,
  reactionRoleService,
  joinRoleService,
  applicationService,
} = await import("../src/services.js");
const { registerEvents } = await import("../src/events/index.js");
const { setClient } = await import("../src/clientStore.js");
const { buildTranscriptHtml, buildTranscriptTxt } = await import(
  "@central-dev/shared"
);
const { Events, PermissionFlagsBits } = await import("discord.js");
const { EventEmitter } = await import("node:events");

const GUILD_ID = "g-sim-001";
const OPENER_ID = "u-opener-001";
const ADMIN_ID = "u-admin-001";
const BOT_ID = "u-bot-001";
const DEV_ROLE_ID = "role-dev-001";
const ADMIN_ROLE_ID = "role-admin-001";
const STAFF_ROLE_ID = "role-staff-001";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra?: string) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra ? ` -> ${extra}` : ""}`);
  }
}

async function resetDb() {
  await prisma.$executeRawUnsafe(`DELETE FROM "Application";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ApplicationReviewRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ApplicationAnnounceRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "TicketMessage";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "Ticket";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "TicketReason";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ReactionRoleEntry";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ReactionRoleMessage";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildJoinRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "StaffRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "CloseRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "AdminRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "AuditLog";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "Guild";`);
}

let seq = 0;
const nextId = (prefix: string) => `${prefix}-${++seq}`;

const roles = new Map<any, any>();
function makeRole(id: string, name: string, opts: any = {}) {
  const role = {
    id,
    name,
    position: opts.position ?? 0,
    managed: opts.managed ?? false,
    color: opts.color ?? 0,
    hoist: false,
  };
  roles.set(id, role);
  return role;
}

makeRole("role-everyone", "@everyone", { position: 0 });
const adminRole = makeRole(ADMIN_ROLE_ID, "Admin", { position: 10 });
makeRole(STAFF_ROLE_ID, "Staff", { position: 7 });
makeRole(DEV_ROLE_ID, "Dev Verificado", { position: 5 });

const members = new Map<string, any>();
function makeMember(id: string, displayName: string, opts: any = {}) {
  const member: any = {
    id,
    user: { id, bot: opts.bot ?? false },
    displayName,
    guild: null as any,
    roles: {
      cache: (() => {
        const cache = new Map<any, any>();
        (cache as any).some = (fn: (role: any) => boolean) => {
          for (const role of cache.values()) {
            if (fn(role)) {
              return true;
            }
          }
          return false;
        };
        return cache;
      })(),
      has: (roleId: string) => member.roles.cache.has(roleId),
      add: async (roleId: string) => {
        member.roles.cache.set(roleId, roles.get(roleId) ?? { id: roleId });
      },
      remove: async (roleId: string) => {
        member.roles.cache.delete(roleId);
      },
      highest: null as any,
    },
    dms: [] as any[],
    send: async (payload: any) => {
      member.dms.push(payload);
    },
    permissions: {
      has: () => Boolean(opts.manageGuild),
    },
  };
  member.guild = guildRef;
  members.set(id, member);
  return member;
}

const channels = new Map<string, any>();
(channels as any).find = function (
  fn: (channel: any) => boolean,
): any {
  for (const value of this.values()) {
    if (fn(value)) {
      return value;
    }
  }
  return undefined;
};
let guildRef: any = null;
const deletedChannels = new Set<string>();

function msgCollection(arr: any[]) {
  return {
    size: arr.length,
    values: () => arr.slice().values(),
    lastKey: () => (arr.length ? arr[arr.length - 1].id : undefined),
  };
}

function makeMessage(
  channel: any,
  payload: any,
  author: any = null,
) {
  const files = payload?.files ?? [];
  const attachments = new Map<any, any>();
  for (const file of files) {
    attachments.set(file.name, {
      name: file.name,
      url: `https://cdn.example/${file.name}`,
    });
  }
  const msg: any = {
    id: nextId("msg"),
    channelId: channel.id,
    channel,
    guild: guildRef,
    content:
      typeof payload === "string" ? payload : (payload?.content ?? ""),
    embeds: payload?.embeds ?? [],
    components: payload?.components ?? [],
    attachments,
    author: author ?? {
      id: BOT_ID,
      displayName: "Central Dev",
      username: "Central Dev",
      displayAvatarURL: () => "https://cdn.example/bot.png",
    },
    createdAt: new Date(),
    createdTimestamp: Date.now(),
    system: false,
    reactions: { cache: [] },
    edit: async (next: any) => {
      msg.content = next.content ?? msg.content;
      msg.embeds = next.embeds ?? msg.embeds;
      msg.components = next.components ?? msg.components;
      return msg;
    },
    react: async () => {
      msg.reactions.cache.push("react");
    },
  };
  return msg;
}

function makeTextChannel(id: string, name: string, opts: any = {}) {
  const messages: any[] = [];
  const sent: any[] = [];
  const channel: any = {
    id,
    name,
    type: opts.type ?? 0,
    parentId: opts.parent ?? null,
    guild: guildRef,
    sent,
    isTextBased: () => true,
    messages: {
      fetch: async (arg?: any) => {
        if (typeof arg === "string") {
          return messages.find((m) => m.id === arg);
        }
        let list = messages;
        if (arg?.before) {
          const idx = messages.findIndex((m) => m.id === arg.before);
          if (idx >= 0) list = messages.slice(0, idx);
        }
        const selected = list.slice(-(arg?.limit ?? 100));
        return msgCollection(selected.slice().reverse());
      },
      _push: (message: any) => {
        messages.push(message);
      },
    },
    send: async (payload: any) => {
      const msg = makeMessage(channel, payload);
      messages.push(msg);
      sent.push({ payload, message: msg });
      return msg;
    },
    delete: async () => {
      deletedChannels.add(channel.id);
    },
  };
  channels.set(id, channel);
  return channel;
}

function pushUserMessage(
  channel: any,
  member: any,
  content: string,
  attachments: { name: string; url: string }[] = [],
) {
  const payload = { content, embeds: [] };
  const msg = makeMessage(channel, payload, {
    id: member.id,
    displayName: member.displayName,
    username: member.displayName,
    displayAvatarURL: () => `https://cdn.example/av_${member.id}.png`,
  });
  for (const att of attachments) {
    msg.attachments.set(att.name, att);
  }
  channel.messages._push(msg);
  return msg;
}

const panelChannel = makeTextChannel(nextId("ch"), "abrir-ticket");
const ticketChannel = makeTextChannel(nextId("ch"), "ticket-slot");
const transcriptChannel = makeTextChannel(
  nextId("ch"),
  "transcripciones",
  { type: 0 },
);
const autoroleChannel = makeTextChannel(nextId("ch"), "roles");
const announcementChannel = makeTextChannel(nextId("ch"), "anuncios");

const botMember = makeMember(BOT_ID, "Central Dev", {
  bot: true,
  manageGuild: true,
});
botMember.roles.cache.set(ADMIN_ROLE_ID, adminRole);
botMember.roles.highest = adminRole;

const openerMember = makeMember(OPENER_ID, "Shadow");
const adminMember = makeMember(ADMIN_ID, "Admin User", {
  manageGuild: true,
});
adminMember.roles.cache.set(ADMIN_ROLE_ID, adminRole);

guildRef = {
  id: GUILD_ID,
  name: "Sim Guild",
  roles: {
    everyone: roles.get("role-everyone"),
    cache: roles,
    fetch: async () => roles,
  },
  members: {
    me: botMember,
    fetch: async (id: string) => members.get(id),
  },
  channels: {
    cache: channels,
    fetch: async (id?: string) => {
      if (id) return channels.get(id);
      return channels;
    },
    create: async (opts: any) => {
      const ch = makeTextChannel(nextId("ch"), opts.name, opts);
      return ch;
    },
  },
};

botMember.guild = guildRef;
openerMember.guild = guildRef;
adminMember.guild = guildRef;
panelChannel.guild = guildRef;
ticketChannel.guild = guildRef;
transcriptChannel.guild = guildRef;
autoroleChannel.guild = guildRef;

const mockClient = new EventEmitter() as any;
mockClient.guilds = { fetch: async () => guildRef };
setClient(mockClient);
registerEvents(mockClient);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function emitInteraction(partial: any) {
  const replies: string[] = [];
  const interaction: any = {
    id: nextId("interaction"),
    inGuild: () => true,
    member: null,
    user: { id: partial.member?.id ?? BOT_ID },
    guild: guildRef,
    guildId: GUILD_ID,
    channel: panelChannel,
    channelId: panelChannel.id,
    message: {
      id: nextId("msg"),
      guild: guildRef,
      embeds: [],
      components: [],
      edit: async () => undefined,
    },
    isStringSelectMenu: () => false,
    isButton: () => false,
    isModalSubmit: () => false,
    isChatInputCommand: () => false,
    isRepliable: () => true,
    replied: false,
    deferred: false,
    modalShown: null as any,
    showModal: async (modal: any) => {
      interaction.modalShown = modal;
    },
    fields: {
      getTextInputValue: (customId: string) => {
        const values = interaction._fieldValues ?? {};
        return values[customId] ?? "";
      },
    },
    ...partial,
  };
  interaction.reply = async (p: any) => {
    interaction.replied = true;
    replies.push(typeof p === "string" ? p : p?.content);
  };
  interaction.editReply = async (p: any) => {
    replies.push(typeof p === "string" ? p : p?.content);
  };
  interaction.deferReply = async () => {
    interaction.deferred = true;
  };
  interaction.deferUpdate = async () => {
    interaction.deferred = true;
  };
  interaction.update = async (p: any) => {
    interaction.replied = true;
    replies.push(typeof p === "string" ? p : p?.content);
  };
  interaction.followUp = async (p: any) => {
    replies.push(typeof p === "string" ? p : p?.content);
  };
  mockClient.emit(Events.InteractionCreate, interaction);
  await wait(250);
  return { interaction, replies };
}

async function closeTicketViaConfirm(member: any, channel: any) {
  const ask = await emitInteraction({
    customId: "ticket-close",
    member,
    channel,
    channelId: channel.id,
    isButton: () => true,
  });
  const confirm = await emitInteraction({
    customId: "ticket-close-confirm",
    member,
    channel,
    channelId: channel.id,
    deferred: true,
    replied: false,
    isButton: () => true,
  });
  return { ask, confirm };
}

async function main() {
  await resetDb();
  console.log("=== SETUP ===");
  const setupResult = await setupService.run(guildRef);
  check("setup ok", setupResult.ok === true, JSON.stringify(setupResult));
  const guildRow = await prisma.guild.findUnique({ where: { id: GUILD_ID } });
  check("guild panel channel set", Boolean(guildRow?.panelChannelId));
  check("guild category set", Boolean(guildRow?.ticketCategoryId));
  check("guild transcript channel set", Boolean(guildRow?.transcriptChannelId));
  const reasons = await prisma.ticketReason.findMany({
    where: { guildId: GUILD_ID },
  });
  check("reasons seeded 5", reasons.length === 5, `got ${reasons.length}`);
  check(
    "verificacion dev seeded",
    reasons.some((r) => r.label === "Verificacion Dev"),
  );
  const panelMessages = panelChannel.sent;
  check("panel published", panelMessages.length >= 1);
  const reason = reasons[0];
  await prisma.adminRole.create({
    data: { guildId: GUILD_ID, roleId: ADMIN_ROLE_ID },
  });
  await prisma.staffRole.create({
    data: { guildId: GUILD_ID, roleId: STAFF_ROLE_ID },
  });
  await prisma.closeRole.create({
    data: { guildId: GUILD_ID, roleId: "role-close-001" },
  });

  console.log("=== SETUP IDEMPOTENTE ===");
  const setupAgain = await setupService.run(guildRef);
  check("setup idempotente ok", setupAgain.ok === true);
  const reasonsAfter = await prisma.ticketReason.count({
    where: { guildId: GUILD_ID },
  });
  check("no razones duplicadas", reasonsAfter === 5, `got ${reasonsAfter}`);

  console.log("=== ABRIR TICKET (handler select menu) ===");
  const { replies: openReplies } = await emitInteraction({
    customId: "ticket-panel",
    values: [reason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  check(
    "reply ticket abierto",
    openReplies.some((r) => r.startsWith("Ticket abierto en")),
    JSON.stringify(openReplies),
  );
  const ticket1 = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID },
    orderBy: { createdAt: "desc" },
  });
  check("ticket creado OPEN", ticket1?.status === "OPEN", JSON.stringify(ticket1));
  check("ticket number 1", ticket1?.number === 1, `got ${ticket1?.number}`);
  check("ticket en ciclo 1", ticket1?.cycle === 1, `got ${ticket1?.cycle}`);
  const reasonAfterOpen = await prisma.ticketReason.findUnique({
    where: { id: reason.id },
  });
  check(
    "contador de panel en 1",
    reasonAfterOpen?.ticketCounter === 1,
    `got ${reasonAfterOpen?.ticketCounter}`,
  );
  const ticketChannelRow = ticket1
    ? channels.get(ticket1.channelId)
    : undefined;
  check("canal ticket creado", Boolean(ticketChannelRow));
  check(
    "canal con nombre del panel",
    ticketChannelRow?.name === "soporte-general-1",
    `got ${ticketChannelRow?.name}`,
  );
  check(
    "canal ticket con controles",
    ticketChannelRow?.sent.some(
      (s: any) => (s.payload.components?.length ?? 0) > 0,
    ),
  );
  const openMsg = ticketChannelRow?.sent[0]?.message;
  check(
    "ping solo roles que atienden",
    Boolean(openMsg?.content?.includes(`<@&${STAFF_ROLE_ID}>`)) &&
      !openMsg?.content?.includes(`<@&${ADMIN_ROLE_ID}>`) &&
      !openMsg?.content?.includes("<@&role-close-001>"),
    JSON.stringify(openMsg?.content),
  );

  console.log("=== NUMERACION CONSECUTIVA POR PANEL ===");
  for (let i = 0; i < 2; i++) {
    await emitInteraction({
      customId: "ticket-panel",
      values: [reason.id],
      member: openerMember,
      channel: panelChannel,
      isStringSelectMenu: () => true,
    });
  }
  const t2 = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, number: 2 },
  });
  const t3 = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, number: 3 },
  });
  check("segundo ticket numero 2", t2?.number === 2, `got ${t2?.number}`);
  check("tercer ticket numero 3", t3?.number === 3, `got ${t3?.number}`);
  const closeChannel1 = channels.get(ticket1!.channelId);
  await closeTicketViaConfirm(adminMember, closeChannel1);
  const closed1 = await prisma.ticket.findUnique({ where: { id: ticket1!.id } });
  check("ticket 1 cerrado", closed1?.status === "CLOSED");
  await emitInteraction({
    customId: "ticket-panel",
    values: [reason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  const t4 = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, number: 4 },
  });
  check(
    "sigue en 4 aunque el 1 este cerrado",
    t4?.number === 4,
    `got ${t4?.number}`,
  );
  const reasonAfterFour = await prisma.ticketReason.findUnique({
    where: { id: reason.id },
  });
  check(
    "contador de panel en 4",
    reasonAfterFour?.ticketCounter === 4,
    `got ${reasonAfterFour?.ticketCounter}`,
  );

  console.log("=== TRANSCRIPCION (con adjuntos y avatares) ===");
  const t2Channel = channels.get(t2!.channelId);
  const transcriptService = new TranscriptService();
  pushUserMessage(t2Channel, openerMember, "Hola, tengo un problema", [
    { name: "logs.txt", url: "https://cdn.example/logs.txt" },
  ]);
  pushUserMessage(t2Channel, adminMember, "Revisando tu caso...");
  const storedCount = await transcriptService.fetchAndStoreMessages(
    t2Channel,
    t2!.id,
  );
  check("mensajes almacenados", storedCount >= 2, `got ${storedCount}`);
  const storedMsgs = await prisma.ticketMessage.findMany({
    where: { ticketId: t2!.id },
  });
  const userMsgs = storedMsgs.filter(
    (m) => m.authorId === OPENER_ID || m.authorId === ADMIN_ID,
  );
  check("authorName guardado", userMsgs.every((m) => m.authorName));
  check("avatar guardado", userMsgs.every((m) => m.authorAvatarUrl));
  check(
    "adjuntos guardados",
    userMsgs.some(
      (m) =>
        Array.isArray(m.attachmentUrls) &&
        (m.attachmentUrls as any[]).some((a) => a.name === "logs.txt"),
    ),
  );
  const html = buildTranscriptHtml(
    { number: t2!.number, openerId: OPENER_ID, reason: reason.label },
    storedMsgs.map((m) => ({
      authorId: m.authorId,
      authorName: m.authorName,
      authorAvatarUrl: m.authorAvatarUrl,
      content: m.content,
      attachmentUrls: m.attachmentUrls as any,
      sentAt: m.sentAt,
    })),
  );
  check("html con adjunto", html.includes("logs.txt"));
  check("html con avatar", html.includes("cdn.example/av_"));
  const txt = buildTranscriptTxt(
    { number: t2!.number, openerId: OPENER_ID, reason: reason.label },
    storedMsgs.map((m) => ({
      authorId: m.authorId,
      authorName: m.authorName,
      content: m.content,
      attachmentUrls: m.attachmentUrls as any,
      sentAt: m.sentAt,
    })),
  );
  check("txt con adjunto", txt.includes("[Adjunto] logs.txt"));

  console.log("=== RECLAMAR (handler boton, admin) ===");
  const claimChannel = channels.get(t2!.channelId);
  const { replies: claimReplies } = await emitInteraction({
    customId: "ticket-claim",
    member: adminMember,
    channel: claimChannel,
    isButton: () => true,
  });
  const ticketAfterClaim = await prisma.ticket.findUnique({
    where: { id: t2!.id },
  });
  check("ticket CLAIMED", ticketAfterClaim?.status === "CLAIMED");
  check("reply reclamado", claimReplies.some((r) => r.includes("reclamado")));

  console.log("=== CERRAR (handler boton, admin) ===");
  transcriptChannel.sent.length = 0;
  const { confirm: closeConfirm } = await closeTicketViaConfirm(adminMember, claimChannel);
  const closeReplies = closeConfirm.replies;
  const ticketAfterClose = await prisma.ticket.findUnique({
    where: { id: t2!.id },
  });
  check("ticket CLOSED", ticketAfterClose?.status === "CLOSED");
  check("transcriptUrl seteado", Boolean(ticketAfterClose?.transcriptUrl));
  check("canal ticket eliminado", deletedChannels.has(claimChannel.id));
  const filesSent = transcriptChannel.sent.flatMap(
    (s: any) => s.payload.files ?? [],
  );
  check(
    "transcripcion html publicada",
    filesSent.some(
      (f: any) =>
        f.name === `ticket-soporte-general-${t2!.number}.html`,
    ),
    JSON.stringify(filesSent.map((f: any) => f.name)),
  );
  check(
    "transcripcion txt publicada",
    filesSent.some(
      (f: any) =>
        f.name === `ticket-soporte-general-${t2!.number}.txt`,
    ),
  );
  const htmlFromFile = filesSent.find(
    (f: any) => f.name === `ticket-soporte-general-${t2!.number}.html`,
  );
  const htmlContent = Buffer.from(
    htmlFromFile.attachment ?? "",
    "utf8",
  ).toString();
  const txtFromFile = filesSent.find(
    (f: any) => f.name === `ticket-soporte-general-${t2!.number}.txt`,
  );
  const txtContent = Buffer.from(
    txtFromFile.attachment ?? "",
    "utf8",
  ).toString();
  check("html file con openerName", htmlContent.includes("Shadow"));
  check("txt file con adjunto", txtContent.includes("[Adjunto] logs.txt"));

  console.log("=== REABRIR (handler boton, admin) ===");
  const { replies: reopenReplies } = await emitInteraction({
    customId: "ticket-reopen",
    member: adminMember,
    channel: claimChannel,
    isButton: () => true,
  });
  const ticketAfterReopen = await prisma.ticket.findUnique({
    where: { id: t2!.id },
  });
  check("ticket OPEN tras reabrir", ticketAfterReopen?.status === "OPEN");
  check("reply reabierto", reopenReplies.some((r) => r.includes("reabierto")));

  console.log("=== REINICIO AL CERRAR TODO EL PANEL ===");
  await closeTicketViaConfirm(adminMember, claimChannel);
  for (const ticket of [t3, t4]) {
    if (!ticket) continue;
    const ch = channels.get(ticket.channelId);
    if (!ch) continue;
    await closeTicketViaConfirm(adminMember, ch);
  }
  let activeCount = 0;
  for (let attempt = 0; attempt < 20; attempt++) {
    activeCount = await prisma.ticket.count({
      where: {
        guildId: GUILD_ID,
        status: { in: ["OPEN", "CLAIMED"] },
      },
    });
    if (activeCount === 0) break;
    await wait(100);
  }
  check("panel sin tickets activos", activeCount === 0, `got ${activeCount}`);
  const { replies: resetReplies } = await emitInteraction({
    customId: "ticket-panel",
    values: [reason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  const resetChannelId = resetReplies
    .map((reply) => reply.match(/<#([^>]+)>/)?.[1])
    .find(Boolean);
  const ticketAfterReset = resetChannelId
    ? await prisma.ticket.findUnique({
        where: { channelId: resetChannelId },
      })
    : null;
  check(
    "reinicia en 1 tras cerrar todos",
    ticketAfterReset?.number === 1,
    `got ${ticketAfterReset?.number}`,
  );
  check(
    "reinicio arranca ciclo nuevo",
    ticketAfterReset?.cycle === 2,
    `got ${ticketAfterReset?.cycle}`,
  );
  const reasonAfterReset = await prisma.ticketReason.findUnique({
    where: { id: reason.id },
  });
  check(
    "contador de panel reiniciado a 1",
    reasonAfterReset?.ticketCounter === 1,
    `got ${reasonAfterReset?.ticketCounter}`,
  );

  console.log("=== AUTOROLES: publicar mensaje + reaccion ===");
  const published = await reactionRoleService.publish(guildRef, autoroleChannel.id, {
    title: "Elige tu rol",
    description: "Reacciona para obtener tu rol",
    color: 0x5865f2,
    entries: [{ emoji: "🙋", roleId: DEV_ROLE_ID }],
  });
  check("mensaje autorol en DB", Boolean(published));
  const publishedMsg = autoroleChannel.sent.at(-1)?.message;
  check("reaccion agregada al mensaje", publishedMsg?.reactions.cache.length === 1);
  await reactionRoleService.onReactionAdd(
    {
      partial: false,
      message: publishedMsg,
      emoji: { name: "🙋", id: null },
    } as any,
    openerMember as any,
  );
  check(
    "rol asignado por reaccion",
    openerMember.roles.cache.has(DEV_ROLE_ID),
  );

  console.log("=== AUTOROL DE ENTRADA ===");
  await prisma.guildJoinRole.upsert({
    where: { guildId: GUILD_ID },
    update: { roleId: DEV_ROLE_ID, enabled: true },
    create: { guildId: GUILD_ID, roleId: DEV_ROLE_ID, enabled: true },
  });
  const newbie = makeMember(nextId("u"), "Newbie");
  await joinRoleService.apply(newbie);
  check("join role asignado", newbie.roles.cache.has(DEV_ROLE_ID));

  console.log("=== POSTULACIONES: FLUJO COMPLETO ===");
  const appRoleId = "role-app-new";
  makeRole(appRoleId, "Staff Nuevo", { position: 9 });
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: {
      announcementChannelId: announcementChannel.id,
      applicationRoleId: appRoleId,
      applicationQuestions: [
        {
          label: "Por que quieres ser staff?",
          placeholder: "Cuentanos tu motivacion",
          required: true,
          maxLength: 1024,
        },
        {
          label: "Experiencia",
          placeholder: null,
          required: false,
          maxLength: 4000,
        },
      ] as any,
      applicationAcceptImageUrl: "https://cdn.example/aceptado.png",
      applicationRejectImageUrl: "https://cdn.example/rechazado.png",
    },
  });
  const appReason = await prisma.ticketReason.create({
    data: {
      guildId: GUILD_ID,
      label: "Postulacion",
      description: "Postulate para el staff",
      emoji: "📋",
      isApplication: true,
      sortOrder: 99,
    },
  });
  const { replies: appOpenReplies } = await emitInteraction({
    customId: "ticket-panel",
    values: [appReason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  check(
    "ticket de postulacion abierto",
    appOpenReplies.some((r) => r.startsWith("Ticket abierto en")),
    JSON.stringify(appOpenReplies),
  );
  const appTicket = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, reasonId: appReason.id },
    orderBy: { createdAt: "desc" },
  });
  check("ticket postulacion creado", Boolean(appTicket));
  const appTicketChannel = appTicket
    ? channels.get(appTicket.channelId)
    : undefined;
  check("canal postulacion creado", Boolean(appTicketChannel));
  const buttonCustomId = (c: any) =>
    c.customId ?? c.custom_id ?? c.data?.custom_id;
  check(
    "boton comenzar formulario en vez de controles",
    appTicketChannel?.sent.some(
      (s: any) =>
        (s.payload.components ?? []).some((row: any) =>
          (row.components ?? []).some((c: any) =>
            String(buttonCustomId(c) ?? "").startsWith("application-start:"),
          ),
        ),
    ),
    JSON.stringify(
      appTicketChannel?.sent.flatMap((s: any) => s.payload.components ?? []),
    ),
  );
  const { interaction: startInteraction } = await emitInteraction({
    customId: `application-start:${appTicket!.id}`,
    member: openerMember,
    channel: appTicketChannel,
    isButton: () => true,
  });
  check("modal mostrado al pulsar comenzar", Boolean(startInteraction.modalShown));
  const shownModalId =
    startInteraction.modalShown?.customId ??
    startInteraction.modalShown?.data?.custom_id;
  check(
    "modal con customId del ticket",
    shownModalId === `application-form:${appTicket!.id}`,
    shownModalId,
  );
  const longAnswer = "a".repeat(1100);
  const { replies: formReplies } = await emitInteraction({
    customId: `application-form:${appTicket!.id}`,
    member: openerMember,
    channel: appTicketChannel,
    isModalSubmit: () => true,
    _fieldValues: {
      q0: "Quiero ayudar a la comunidad",
      q1: longAnswer,
    },
  });
  check(
    "formulario enviado",
    formReplies.some((r) => r.includes("Formulario enviado")),
    JSON.stringify(formReplies),
  );
  const storedApp = await prisma.application.findUnique({
    where: { ticketId: appTicket!.id },
  });
  check("application persistida PENDING", storedApp?.status === "PENDING");
  check(
    "respuestas crudas en DB",
    Array.isArray(storedApp?.answers) &&
      (storedApp!.answers as any[])[1]?.answer === longAnswer,
    JSON.stringify(storedApp?.answers),
  );
  const publishedEmbeds = appTicketChannel?.sent.flatMap(
    (s: any) => s.payload.embeds ?? [],
  );
  const publishedFields = publishedEmbeds?.flatMap(
    (e: any) => e.data?.fields ?? e.fields ?? [],
  );
  const experienciaJoined = (publishedFields ?? [])
    .filter((f: any) => f.name.startsWith("Experiencia"))
    .map((f: any) => f.value)
    .join("");
  check(
    "respuestas publicadas tal cual (sin truncar)",
    experienciaJoined === longAnswer,
    `len ${experienciaJoined.length} vs ${longAnswer.length}`,
  );
  check(
    "respuesta larga partida en fields",
    (publishedFields ?? []).some((f: any) =>
      f.name.includes("Experiencia (2/2)"),
    ),
    JSON.stringify(publishedFields?.map((f: any) => f.name)),
  );
  const duplicateReply = await emitInteraction({
    customId: `application-form:${appTicket!.id}`,
    member: openerMember,
    channel: appTicketChannel,
    isModalSubmit: () => true,
    _fieldValues: {
      q0: "otra vez",
      q1: "otra",
    },
  });
  check(
    "segundo envio rechazado",
    duplicateReply.replies.some((r) => r.includes("Ya enviaste")),
    JSON.stringify(duplicateReply.replies),
  );

  const giantChannel = makeTextChannel(nextId("ch"), "postulacion-gigante");
  const giantTicket = await prisma.ticket.create({
    data: {
      number: 98,
      cycle: 1,
      guildId: GUILD_ID,
      channelId: giantChannel.id,
      openerId: openerMember.id,
      reasonId: appReason.id,
      reason: appReason.label,
      status: "OPEN",
    },
  });
  await applicationService.start(guildRef, giantChannel, {
    id: giantTicket.id,
    number: 98,
    label: appReason.label,
  });
  const giantAnswer = "x".repeat(26000);
  await emitInteraction({
    customId: `application-form:${giantTicket.id}`,
    member: openerMember,
    channel: giantChannel,
    isModalSubmit: () => true,
    _fieldValues: {
      q0: giantAnswer,
      q1: "corta",
    },
  });
  const giantEmbeds = giantChannel?.sent.flatMap(
    (s: any) => s.payload.embeds ?? [],
  );
  const giantEmbedChars = (giantEmbeds ?? []).map((e: any) => {
    const fields = e.data?.fields ?? [];
    const fieldChars = fields.reduce(
      (acc: number, f: any) => acc + f.name.length + f.value.length,
      0,
    );
    return fieldChars + (e.data?.title ?? "").length;
  });
  check(
    "respuesta gigante partida en varios embeds",
    (giantEmbeds ?? []).length >= 5,
    `embeds ${(giantEmbeds ?? []).length}`,
  );
  check(
    "ningun embed pasa el limite de 6000",
    giantEmbedChars.every((chars: number) => chars < 6000),
    JSON.stringify(giantEmbedChars),
  );
  const decideResult = await applicationService.decide(
    storedApp!.id,
    "approve",
    ADMIN_ID,
  );
  check("decide approve ok", decideResult.ok === true, decideResult.message);
  const approvedApp = await prisma.application.findUnique({
    where: { id: storedApp!.id },
  });
  check("status ACCEPTED", approvedApp?.status === "ACCEPTED");
  check("decidedById seteado", approvedApp?.decidedById === ADMIN_ID);
  const announceResult = await applicationService.announce(GUILD_ID);
  check("announce ok", announceResult.ok === true);
  const announcedApp = await prisma.application.findUnique({
    where: { id: storedApp!.id },
  });
  check("announced=true", announcedApp?.announced === true);
  check("rol asignado al aceptado", openerMember.roles.cache.has(appRoleId));
  check("DM de bienvenida enviado", openerMember.dms.length >= 1);
  const announcementMsg = announcementChannel.sent.find(
    (s: any) => s.payload.content === "@everyone",
  );
  check("anuncio con @everyone publicado", Boolean(announcementMsg));

  const rejectTicket = await prisma.ticket.create({
    data: {
      number: 99,
      cycle: 1,
      guildId: GUILD_ID,
      channelId: nextId("ch"),
      openerId: openerMember.id,
      reasonId: appReason.id,
      reason: appReason.label,
      status: "OPEN",
    },
  });
  await prisma.application.create({
    data: {
      guildId: GUILD_ID,
      ticketId: rejectTicket.id,
      userId: openerMember.id,
      reasonId: appReason.id,
      reasonLabel: appReason.label,
      answers: [{ label: "q", answer: "no" }] as any,
      status: "REJECTED",
      decidedById: ADMIN_ID,
      decidedAt: new Date(),
    },
  });
  const terminateResult = await applicationService.terminate(GUILD_ID);
  check("terminate ok", terminateResult.ok === true);
  const rejectedApp = await prisma.application.findUnique({
    where: { ticketId: rejectTicket.id },
  });
  check("notified=true", rejectedApp?.notified === true);
  check("DM de rechazo enviado", openerMember.dms.length >= 2);

  console.log("=== AUDIT ===");
  const audits = await prisma.auditLog.findMany({
    where: { guildId: GUILD_ID },
  });
  check(
    "audit de apertura",
    audits.some((a) => a.action === "TICKET_OPENED"),
  );
  check(
    "audit de reaction role",
    audits.some((a) => a.action === "ROLE_REACTION_ASSIGNED"),
  );

  console.log(`\nRESULTADO: ${pass} PASS, ${fail} FAIL`);
  if (fail > 0) {
    process.exit(1);
  }
  await prisma.$disconnect();
  process.exit(0);
}

main().catch(async (err) => {
  console.error("SIM ERROR", err);
  process.exit(1);
});
