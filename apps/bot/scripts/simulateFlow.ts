process.env.DATABASE_URL = "file:./sim-flow.db";
process.env.DEV_SIM = "1";

import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
  economyService,
  dailyService,
  workService,
  shopService,
  businessService,
  leaderboardService,
  gameManager,
  giveawayService,
  dailyQuestService,
  achievementService,
  seasonalEventService,
  backupService,
  backupScheduleService,
  xpService,
  automodService,
  pollService,
  tagService,
  appealService,
  voiceCounterService,
  reputationService,
  communityFeedService,
} = await import("../src/services.js");
const { isCronDue } = await import("../src/modules/backups/BackupService.js");
const { activityService } = await import("../src/services.js");
const { registerEvents } = await import("../src/events/index.js");
const { setClient } = await import("../src/clientStore.js");
const { sendPreview } = await import("../src/messages.js");
const { buildTranscriptHtml, buildTranscriptTxt, COMMUNITY_FEED_JACKPOT_MIN_NET } =
  await import("@central-dev/shared");
const { Events, PermissionFlagsBits, EmbedBuilder } = await import("discord.js");
const { EventEmitter } = await import("node:events");

const GUILD_ID = "g-sim-001";
const OPENER_ID = "u-opener-001";
const ADMIN_ID = "u-admin-001";
const BOT_ID = "u-bot-001";
const DEV_ROLE_ID = "role-dev-001";
const ADMIN_ROLE_ID = "role-admin-001";
const STAFF_ROLE_ID = "role-staff-001";

const SIM_AREAS: Record<string, string[]> = {
  all: [
    "setup",
    "setup-idempotente",
    "tickets",
    "numeracion",
    "transcripcion",
    "claim",
    "close",
    "reopen",
    "reset",
    "autoroles",
    "autorol-entrada",
    "postulaciones",
    "claim-unclaim",
    "reviews",
    "audit",
    "economia-seed",
    "economia-ledger",
    "economia-shop",
    "minijuegos",
    "negocios",
    "leaderboard",
    "retencion",
    "backups",
    "sistemas",
    "reputacion",
    "comunidadviva",
  ],
  tickets: [
    "setup",
    "setup-idempotente",
    "tickets",
    "numeracion",
    "transcripcion",
    "claim",
    "close",
    "reopen",
    "reset",
    "claim-unclaim",
    "reviews",
    "audit",
  ],
  autoroles: ["setup", "autoroles", "autorol-entrada"],
  postulaciones: ["setup", "setup-idempotente", "postulaciones"],
  economia: ["setup", "economia-seed", "economia-ledger", "economia-shop", "negocios", "leaderboard"],
  retencion: ["setup", "retencion"],
  backups: ["setup", "backups"],
  minijuegos: ["setup", "minijuegos"],
  bienvenidas: ["bienvenida", "despedida", "boost", "preview"],
  reputacion: ["setup", "reputacion"],
  comunidadviva: ["comunidadviva"],
};

const filterArg = process.argv.find((arg) => arg.startsWith("--filter="));
const filter = filterArg ? filterArg.slice("--filter=".length) : "all";
const activeAreas = SIM_AREAS[filter];
if (!activeAreas) {
  console.error(`Area de filtro invalida: ${filter}`);
  process.exit(1);
}

const sections: Record<string, { pass: number; fail: number }> = {};
let currentArea = "setup";

function section(area: string): boolean {
  currentArea = area;
  sections[area] ??= { pass: 0, fail: 0 };
  return activeAreas.includes(area);
}

function check(name: string, cond: boolean, extra?: string) {
  const current = sections[currentArea] ?? { pass: 0, fail: 0 };
  if (cond) {
    current.pass += 1;
    console.log(`PASS ${name}`);
  } else {
    current.fail += 1;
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
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyInventory";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyBusiness";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "FishCatch";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GameSession";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GameRecord";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyItem";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyJob";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyBusinessDefinition";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyFish";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyTriviaQuestion";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyGameConfig";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyTransaction";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyUser";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "EconomyConfig";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildGiveawayEntry";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildGiveaway";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildDailyQuestCompletion";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildDailyQuest";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "AchievementUnlock";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "Achievement";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildSeasonalEvent";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildBackupAsset";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildBackupSchedule";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildBackup";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "LevelRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "AutomodRule";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "PollVote";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "Poll";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "GuildTag";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "Appeal";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "VoiceCounter";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ReputationEvidence";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ReputationEntry";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "Vouch";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ReputationRole";`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ReputationReviewRole";`);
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
    permissions: { bitfield: 0n },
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
    user: {
      id,
      bot: opts.bot ?? false,
      username: opts.username ?? displayName,
      displayAvatarURL: () => `https://cdn.example/av_${id}.png`,
    },
    displayName,
    premiumSince: opts.premiumSince ?? null,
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
    guildId: GUILD_ID,
    content:
      typeof payload === "string" ? payload : (payload?.content ?? ""),
    embeds: payload?.embeds ?? [],
    components: payload?.components ?? [],
    attachments,
    stickers: new Map(),
    mentions: {
      users: new Map(),
      roles: new Map(),
      channels: new Map(),
    },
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
    isSendable: () => true,
    isDMBased: () => false,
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
    createWebhook: async () => ({
      send: async (payload: any) => {
        channel.sent.push({ webhook: true, payload });
      },
    }),
    setParent: async (parentId: string, _opts?: any) => {
      channel.parentId = parentId;
      return channel;
    },
    setName: async (name: string) => {
      channel.name = name;
      return channel;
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
  extras: any = {},
) {
  const payload = { content, embeds: extras.embeds ?? [] };
  const msg = makeMessage(channel, payload, {
    id: member.id,
    displayName: member.displayName,
    username: member.displayName,
    displayAvatarURL: () => `https://cdn.example/av_${member.id}.png`,
  });
  for (const att of attachments) {
    msg.attachments.set(att.name, att);
  }
  for (const sticker of extras.stickers ?? []) {
    msg.stickers.set(sticker.id, sticker);
  }
  if (extras.mentions) {
    msg.mentions = extras.mentions;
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
const openerTwoMember = makeMember("u-opener-002", "Shadow Dos");
const openerThreeMember = makeMember("u-opener-003", "Shadow Tres");
const adminMember = makeMember(ADMIN_ID, "Admin User", {
  manageGuild: true,
});
adminMember.roles.cache.set(ADMIN_ROLE_ID, adminRole);

guildRef = {
  id: GUILD_ID,
  name: "Sim Guild",
  memberCount: 42,
  premiumSubscriptionCount: 3,
  premiumTier: 2,
  roles: {
    everyone: roles.get("role-everyone"),
    cache: roles,
    fetch: async () => roles,
    create: async (opts: any) => {
      const role = makeRole(nextId("role"), opts.name, {
        position: opts.position ?? 0,
        color: opts.color ?? 0,
      });
      return role;
    },
  },
  members: {
    me: botMember,
    cache: members,
    fetch: async (id?: string) => {
      if (!id) return members;
      return members.get(id) ?? null;
    },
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
  setName: async () => undefined,
  setIcon: async () => undefined,
};

const targetRoles = new Map<any, any>();
const targetChannels = new Map<string, any>();
function makeTargetRole(id: string, name: string) {
  const role: any = { id, name, color: 0, hoist: false, mentionable: false, permissions: "0" };
  targetRoles.set(id, role);
  return role;
}
function makeTargetChannel(id: string, name: string, type: number) {
  const channel: any = {
    id,
    name,
    type,
    parentId: null,
    guild: targetGuildRef,
    isTextBased: () => true,
    permissionOverwrites: { set: async () => undefined },
    createWebhook: async () => ({
      send: async () => undefined,
    }),
  };
  targetChannels.set(id, channel);
  return channel;
}
const targetGuildRef: any = {
  id: "g-sim-target-001",
  name: "Guild Destino",
  roles: {
    everyone: makeTargetRole("t-everyone", "@everyone"),
    cache: targetRoles,
    fetch: async () => targetRoles,
    create: async (opts: any) => {
      const role = makeTargetRole(nextId("trole"), opts.name);
      role.color = opts.color ?? 0;
      role.hoist = opts.hoist ?? false;
      role.mentionable = opts.mentionable ?? false;
      role.permissions = String(opts.permissions ?? "0");
      return role;
    },
  },
  channels: {
    cache: targetChannels,
    fetch: async () => targetChannels,
    create: async (opts: any) => {
      const channel = makeTargetChannel(nextId("tch"), opts.name, opts.type ?? 0);
      channel.parentId = opts.parent ?? null;
      return channel;
    },
  },
  setName: async () => undefined,
  setIcon: async () => undefined,
};

botMember.guild = guildRef;
openerMember.guild = guildRef;
openerTwoMember.guild = guildRef;
openerThreeMember.guild = guildRef;
adminMember.guild = guildRef;
panelChannel.guild = guildRef;
ticketChannel.guild = guildRef;
transcriptChannel.guild = guildRef;
autoroleChannel.guild = guildRef;

const mockClient = new EventEmitter() as any;
mockClient.guilds = { fetch: async () => guildRef };
mockClient.channels = {
  fetch: async (channelId: string) => channels.get(channelId) ?? null,
};
mockClient.users = {
  fetch: async (userId: string) => {
    const member = members.get(userId);
    return {
      id: userId,
      send: async (payload: any) => {
        if (member) {
          member.dms.push(payload);
        }
      },
    };
  },
};
const eventHandlers = new Map<string, Array<(...args: any[]) => unknown>>();
mockClient.on = (event: string, handler: (...args: any[]) => unknown) => {
  const list = eventHandlers.get(event) ?? [];
  list.push(handler);
  eventHandlers.set(event, list);
  return mockClient;
};
mockClient.once = mockClient.on;
mockClient.emit = async (event: string, ...args: any[]) => {
  for (const handler of eventHandlers.get(event) ?? []) {
    try {
      await handler(...args);
    } catch (err) {
      console.error("SIM HANDLER ERROR", event, err);
    }
  }
  return true;
};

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
    isUserContextMenuCommand: () => false,
    isMessageContextMenuCommand: () => false,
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
  await mockClient.emit(Events.InteractionCreate, interaction);
  await wait(50);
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

async function startMinigame(
  game: string,
  amount: number,
  options: Record<string, string | number | undefined> = {},
  member = openerMember,
) {
  const replies: string[] = [];
  const interaction: any = {
    id: nextId("interaction"),
    inGuild: () => true,
    member,
    user: { id: member.id },
    guild: guildRef,
    guildId: GUILD_ID,
    channel: panelChannel,
    channelId: panelChannel.id,
    deferred: true,
    replied: false,
    reply: async (p: any) => {
      replies.push(typeof p === "string" ? p : p?.content);
    },
    editReply: async (p: any) => {
      replies.push(typeof p === "string" ? p : p?.content);
    },
    deferReply: async () => {
      interaction.deferred = true;
    },
    fetchReply: async () => ({ id: nextId("msg") }),
  };
  await gameManager.create(interaction as any, game as any, amount, options);
  await wait(300);
  return { interaction, replies };
}

let reason: any;
let ticket1: any;
let t2: any;
let t3: any;
let t4: any;
let claimChannel: any;
let staffMember: any;

async function secSetup() {
  console.log("=== SETUP ===");
  const setupResult = await setupService.run(guildRef);
  check("setup ok", setupResult.ok === true, JSON.stringify(setupResult));
  const guildRow = await prisma.guild.findUnique({ where: { id: GUILD_ID } });
  check("guild panel channel set", Boolean(guildRow?.panelChannelId));
  check("guild category set", Boolean(guildRow?.ticketCategoryId));
  check("guild transcript channel set", Boolean(guildRow?.transcriptChannelId));
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { reviewEnabled: false },
  });
  const reasons = await prisma.ticketReason.findMany({
    where: { guildId: GUILD_ID },
  });
  check("reasons seeded 6", reasons.length === 6, `got ${reasons.length}`);
  check(
    "verificacion dev seeded",
    reasons.some((r) => r.label === "Verificacion Dev"),
  );
  const panelMessages = panelChannel.sent;
  check("panel published", panelMessages.length >= 1);
  reason = reasons[0];
  await prisma.adminRole.create({
    data: { guildId: GUILD_ID, roleId: ADMIN_ROLE_ID },
  });
  await prisma.staffRole.create({
    data: { guildId: GUILD_ID, roleId: STAFF_ROLE_ID },
  });
  await prisma.closeRole.create({
    data: { guildId: GUILD_ID, roleId: "role-close-001" },
  });
}

async function secSetupIdempotente() {
  console.log("=== SETUP IDEMPOTENTE ===");
  const setupAgain = await setupService.run(guildRef);
  check("setup idempotente ok", setupAgain.ok === true);
  const reasonsAfter = await prisma.ticketReason.count({
    where: { guildId: GUILD_ID },
  });
  check("no razones duplicadas", reasonsAfter === 6, `got ${reasonsAfter}`);
}

async function secTickets() {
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
    openReplies.some((r) => r.startsWith("Tu ticket se abrio en")),
    JSON.stringify(openReplies),
  );
  ticket1 = await prisma.ticket.findFirst({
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
    ticketChannelRow?.name === "🙋-soporte-general-1",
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
}

async function waitForTicketClosed(ticketId: string) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const row = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (row?.status === "CLOSED") {
      return row;
    }
    await wait(100);
  }
  return prisma.ticket.findUnique({ where: { id: ticketId } });
}

async function waitForTicketNumber(number: number) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const found = await prisma.ticket.findFirst({
      where: { guildId: GUILD_ID, number },
      orderBy: { createdAt: "desc" },
    });
    if (found) {
      return found;
    }
    await wait(100);
  }
  return null;
}

async function secNumeracion() {
  console.log("=== NUMERACION CONSECUTIVA POR PANEL ===");
  const ticketsNumerados: any[] = [];
  for (const opener of [openerTwoMember, openerThreeMember]) {
    await emitInteraction({
      customId: "ticket-panel",
      values: [reason.id],
      member: opener,
      channel: panelChannel,
      isStringSelectMenu: () => true,
    });
    ticketsNumerados.push(await waitForTicketNumber(ticketsNumerados.length + 2));
  }
  t2 = ticketsNumerados[0];
  t3 = ticketsNumerados[1];
  check("segundo ticket numero 2", t2?.number === 2, `got ${t2?.number}`);
  check("tercer ticket numero 3", t3?.number === 3, `got ${t3?.number}`);
  const closeChannel1 = channels.get(ticket1!.channelId);
  await closeTicketViaConfirm(adminMember, closeChannel1);
  const closed1 = await waitForTicketClosed(ticket1!.id);
  check("ticket 1 cerrado", closed1?.status === "CLOSED");
  await emitInteraction({
    customId: "ticket-panel",
    values: [reason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  t4 = await waitForTicketNumber(4);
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
}

async function secTranscripcion() {
  console.log("=== TRANSCRIPCION (con adjuntos y avatares) ===");
  const t2Channel = channels.get(t2!.channelId);
  const transcriptService = new TranscriptService();
  pushUserMessage(t2Channel, openerMember, "Hola, tengo un problema", [
    { name: "logs.txt", url: "https://cdn.example/logs.txt" },
  ]);
  pushUserMessage(t2Channel, adminMember, "Revisando tu caso...");
  pushUserMessage(
    t2Channel,
    openerMember,
    "Avise a <@u-admin-001> con el emoji <:sim:123456789012345678>",
    [],
    {
      mentions: {
        users: new Map([
          [
            "u-admin-001",
            { displayName: "Admin User", username: "Admin User", partial: false },
          ],
        ]),
        roles: new Map(),
        channels: new Map(),
      },
      stickers: [
        {
          id: "st-1",
          name: "Wave",
          url: "https://cdn.example/wave.png",
          format: 1,
        },
      ],
      embeds: [
        {
          title: "Cuidado con los spoilers",
          description: "Mira el gif",
          color: 0x5865f2,
          fields: [{ name: "Campo", value: "Valor", inline: true }],
          image: { url: "https://cdn.example/gif.gif" },
        },
      ],
    },
  );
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
  check(
    "mencion resuelta a nombre real",
    userMsgs.some((m) => m.content.includes("@Admin User")),
  );
  check(
    "emoji custom conservado en content",
    userMsgs.some((m) => m.content.includes("<:sim:123456789012345678>")),
  );
  check(
    "sticker guardado",
    userMsgs.some(
      (m) =>
        Array.isArray(m.stickerUrls) &&
        (m.stickerUrls as any[]).some((s: any) => s.id === "st-1"),
    ),
  );
  check(
    "embeds guardados",
    userMsgs.some(
      (m) =>
        Array.isArray(m.embedsJson) &&
        (m.embedsJson as any[]).some(
          (e: any) => e.title === "Cuidado con los spoilers",
        ),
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
      stickerUrls: m.stickerUrls as any,
      embeds: m.embedsJson as any,
      sentAt: m.sentAt,
    })),
  );
  check("html con adjunto", html.includes("logs.txt"));
  check("html con avatar", html.includes("cdn.example/av_"));
  check(
    "html con emoji como imagen",
    html.includes("emojis/123456789012345678.png"),
  );
  check("html con sticker", html.includes("cdn.example/wave.png"));
  check("html con embed", html.includes("Cuidado con los spoilers"));
  check("html con gif del embed", html.includes("cdn.example/gif.gif"));
  const txt = buildTranscriptTxt(
    { number: t2!.number, openerId: OPENER_ID, reason: reason.label },
    storedMsgs.map((m) => ({
      authorId: m.authorId,
      authorName: m.authorName,
      content: m.content,
      attachmentUrls: m.attachmentUrls as any,
      stickerUrls: m.stickerUrls as any,
      embeds: m.embedsJson as any,
      sentAt: m.sentAt,
    })),
  );
  check("txt con adjunto", txt.includes("[Adjunto] logs.txt"));
  check("txt con emoji en texto", txt.includes(":sim:"));
  check("txt con sticker", txt.includes("[Sticker] Wave"));
  check("txt con embed", txt.includes("[Embed] Cuidado con los spoilers"));
}

async function secClaim() {
  console.log("=== RECLAMAR (handler boton, admin) ===");
  claimChannel = channels.get(t2!.channelId);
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
}

async function secClose() {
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
  check(
    "boton de link a la transcripcion web",
    transcriptChannel.sent.some((s: any) =>
      JSON.stringify(s.payload.components ?? []).includes(`/t/${t2!.id}`),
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
}

async function secReopen() {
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
}

async function secReset() {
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
  await emitInteraction({
    customId: "ticket-panel",
    values: [reason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  let ticketAfterReset: any = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    ticketAfterReset = await prisma.ticket.findFirst({
      where: {
        guildId: GUILD_ID,
        cycle: { gt: 1 },
        status: { in: ["OPEN", "CLAIMED"] },
      },
      orderBy: { createdAt: "desc" },
    });
    if (ticketAfterReset) {
      break;
    }
    await wait(100);
  }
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
  if (ticketAfterReset) {
    const resetChannel = channels.get(ticketAfterReset.channelId);
    if (resetChannel) {
      await closeTicketViaConfirm(adminMember, resetChannel);
      await waitForTicketClosed(ticketAfterReset.id);
    }
  }
}

async function secAutoroles() {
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
  const roleAudit = await prisma.auditLog.findFirst({
    where: { guildId: GUILD_ID, action: "ROLE_REACTION_ASSIGNED" },
  });
  check("audit de reaction role", Boolean(roleAudit));
}

async function secAutorolEntrada() {
  console.log("=== AUTOROL DE ENTRADA ===");
  await prisma.guildJoinRole.upsert({
    where: { guildId: GUILD_ID },
    update: { roleId: DEV_ROLE_ID, enabled: true },
    create: { guildId: GUILD_ID, roleId: DEV_ROLE_ID, enabled: true },
  });
  const newbie = makeMember(nextId("u"), "Newbie");
  await joinRoleService.apply(newbie);
  check("join role asignado", newbie.roles.cache.has(DEV_ROLE_ID));
}

async function secPostulaciones() {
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
    appOpenReplies.some((r) => r.startsWith("Tu ticket se abrio en")),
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
  const formPosted = appTicketChannel?.sent.some(
    (s: any) =>
      String(s.payload.content ?? "").includes("Completa el formulario"),
  );
  check("formulario de texto publicado en el canal", Boolean(formPosted));
  const storedApp = await prisma.application.findUnique({
    where: { ticketId: appTicket!.id },
  });
  check(
    "application persistida PENDING al abrir",
    storedApp?.status === "PENDING",
  );
  const appReasonNoFlag = await prisma.ticketReason.create({
    data: {
      guildId: GUILD_ID,
      label: "Postulacion a staff sin flag",
      description: "Razon de postulacion con isApplication false",
      emoji: "📋",
      isApplication: false,
      sortOrder: 100,
    },
  });
  const { replies: fallbackReplies } = await emitInteraction({
    customId: "ticket-panel",
    values: [appReasonNoFlag.id],
    member: openerTwoMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  check(
    "ticket postulacion sin flag abierto",
    fallbackReplies.some((r) => r.startsWith("Tu ticket se abrio en")),
    JSON.stringify(fallbackReplies),
  );
  const fallbackTicket = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, reasonId: appReasonNoFlag.id },
    orderBy: { createdAt: "desc" },
  });
  const fallbackChannel = fallbackTicket
    ? channels.get(fallbackTicket.channelId)
    : undefined;
  const fallbackFormPosted = fallbackChannel?.sent.some(
    (s: any) =>
      String(s.payload.content ?? "").includes("Completa el formulario"),
  );
  check(
    "formulario enviado aunque isApplication sea false (label postulacion)",
    Boolean(fallbackFormPosted),
  );
  const fallbackApp = fallbackTicket
    ? await prisma.application.findUnique({ where: { ticketId: fallbackTicket.id } })
    : null;
  check(
    "application creada con isApplication false (label postulacion)",
    Boolean(fallbackApp),
  );
  const modalAttempt = await emitInteraction({
    customId: `application-form:${appTicket!.id}`,
    member: openerMember,
    channel: appTicketChannel,
    isModalSubmit: () => true,
    _fieldValues: {
      q0: "intento por modal",
      q1: "bloqueado",
    },
  });
  check(
    "envio por modal bloqueado (postulacion ya existe)",
    modalAttempt.replies.some((r) => r.includes("Ya enviaste")),
    JSON.stringify(modalAttempt.replies),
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
    (s: any) => String(s.payload.content ?? "").includes("@everyone"),
  );
  check("anuncio con @everyone publicado", Boolean(announcementMsg));

  const rejectChannel = makeTextChannel(nextId("ch"), "postulacion-rechazo");
  const rejectTicket = await prisma.ticket.create({
    data: {
      number: 99,
      cycle: 1,
      guildId: GUILD_ID,
      channelId: rejectChannel.id,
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

  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { applicationsOpen: false },
  });
  const closedStart = await prisma.ticket.count({
    where: { guildId: GUILD_ID, reasonId: appReason.id },
  });
  const { replies: closedReplies } = await emitInteraction({
    customId: "ticket-panel",
    values: [appReason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  check(
    "postulacion cerrada: aviso ephemeral",
    closedReplies.some((r) => r.includes("no hay postulaciones activas")),
    JSON.stringify(closedReplies),
  );
  const closedAfter = await prisma.ticket.count({
    where: { guildId: GUILD_ID, reasonId: appReason.id },
  });
  check(
    "postulacion cerrada: no abre ticket",
    closedAfter === closedStart,
    `got ${closedAfter} vs ${closedStart}`,
  );
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { applicationsOpen: true },
  });
  for (const ticket of [appTicket, giantTicket, rejectTicket, fallbackTicket]) {
    if (!ticket) {
      continue;
    }
    const channel = channels.get(ticket.channelId);
    if (channel) {
      await closeTicketViaConfirm(adminMember, channel);
      await waitForTicketClosed(ticket.id);
    }
  }
}

async function secClaimUnclaim() {
  console.log("=== CLAIM / UNCLAIM (staff) ===");
  staffMember = makeMember(nextId("u"), "Staff Uno");
  staffMember.roles.cache.set(STAFF_ROLE_ID, roles.get(STAFF_ROLE_ID));
  staffMember.roles.cache.set(
    "role-close-001",
    makeRole("role-close-001", "Cierre"),
  );
  const claimOpen = await emitInteraction({
    customId: "ticket-panel",
    values: [reason.id],
    member: openerMember,
    channel: panelChannel,
    isStringSelectMenu: () => true,
  });
  const claimTicket = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, status: "OPEN" },
    orderBy: { createdAt: "desc" },
  });
  const claimCh = channels.get(claimTicket!.channelId);
  await emitInteraction({
    customId: "ticket-claim",
    member: staffMember,
    channel: claimCh,
    channelId: claimCh.id,
    isButton: () => true,
  });
  const claimedRow = await prisma.ticket.findUnique({
    where: { id: claimTicket!.id },
  });
  check(
    "staff reclama ticket",
    claimedRow?.status === "CLAIMED" && claimedRow?.claimedById === staffMember.id,
    JSON.stringify(claimedRow),
  );
  const unclaimClick = await emitInteraction({
    customId: "ticket-unclaim",
    member: staffMember,
    channel: claimCh,
    channelId: claimCh.id,
    isButton: () => true,
  });
  const unclaimedRow = await prisma.ticket.findUnique({
    where: { id: claimTicket!.id },
  });
  check(
    "staff libera el ticket",
    unclaimedRow?.status === "OPEN" && unclaimedRow?.claimedById === null,
    JSON.stringify(unclaimedRow),
  );
  check(
    "reply liberado",
    unclaimClick.replies.some((r) => r.includes("liberado")),
    JSON.stringify(unclaimClick.replies),
  );
  await closeTicketViaConfirm(adminMember, claimCh);
  const claimClosedRow = await waitForTicketClosed(claimTicket!.id);
  check("ticket del unclaim cerrado", claimClosedRow?.status === "CLOSED");
}

async function secReviews() {
  console.log("=== RESEÑAS: EN CANAL CON ESTRELLAS, SIN DM ===");
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { reviewEnabled: true },
  });
  const dmsBefore = openerMember.dms.length;
  const transcriptService = new TranscriptService();

  const openReviewTicket = async () => {
    const opened = await emitInteraction({
      customId: "ticket-panel",
      values: [reason.id],
      member: openerMember,
      channel: panelChannel,
      isStringSelectMenu: () => true,
    });
    let ticket: any = null;
    for (let attempt = 0; attempt < 40; attempt++) {
      ticket = await prisma.ticket.findFirst({
        where: {
          guildId: GUILD_ID,
          reasonId: reason.id,
          status: { in: ["OPEN", "CLAIMED"] },
        },
        orderBy: { createdAt: "desc" },
      });
      if (ticket) {
        break;
      }
      await wait(100);
    }
    if (!ticket) {
      throw new Error(
        `No se pudo abrir el ticket de reseña: ${JSON.stringify(opened.replies)}`,
      );
    }
    return { ticket, channel: channels.get(ticket.channelId) };
  };

  const closeWithStore = async (
    channel: any,
    ticketId: string,
    member: any,
  ) => {
    await transcriptService.fetchAndStoreMessages(channel, ticketId);
    await closeTicketViaConfirm(member, channel);
  };

  const { ticket: revTicket, channel: revChannel } =
    await openReviewTicket();
  pushUserMessage(revChannel, staffMember, "Hola, te ayudo con eso");
  await closeWithStore(revChannel, revTicket.id, adminMember);
  const revAfterSurvey = await prisma.ticket.findUnique({
    where: { id: revTicket.id },
  });
  check(
    "cierre pide reseña: ticket sigue abierto",
    revAfterSurvey?.status !== "CLOSED",
    `got ${revAfterSurvey?.status}`,
  );
  check(
    "reviewRequestedAt seteado",
    Boolean(revAfterSurvey?.reviewRequestedAt),
  );
  const surveyMsg = revChannel.sent.find((s: any) =>
    s.payload.components?.some((row: any) =>
      row.components?.some(
        (c: any) => String(c.data?.custom_id ?? "").startsWith("review-"),
      ),
    ),
  );
  check("survey publicado en el canal", Boolean(surveyMsg));
  const starRow = surveyMsg?.payload.components?.[0];
  check(
    "botones de estrellas (1 a 5)",
    Boolean(starRow) &&
      starRow.components.length === 5 &&
      starRow.components.every(
        (c: any) =>
          c.data?.emoji?.name === "⭐" &&
          String(c.data?.custom_id ?? "").startsWith("review-rate:"),
      ),
    JSON.stringify(starRow?.components),
  );
  const rateClick = await emitInteraction({
    customId: `review-rate:${revTicket.id}:${staffMember.id}:4`,
    member: openerMember,
    channel: revChannel,
    channelId: revChannel.id,
    isButton: () => true,
  });
  const revAfterRate = await prisma.ticket.findUnique({
    where: { id: revTicket.id },
  });
  check(
    "ticket cerrado tras calificar",
    revAfterRate?.status === "CLOSED",
    `got ${revAfterRate?.status}`,
  );
  const reviewRow = await prisma.ticketReview.findUnique({
    where: {
      ticketId_staffId: {
        ticketId: revTicket.id,
        staffId: staffMember.id,
      },
    },
  });
  check(
    "reseña guardada para el staff que atendio",
    reviewRow?.rating === 4 && reviewRow?.reviewerId === OPENER_ID,
    JSON.stringify(reviewRow),
  );
  check(
    "gracias con estrellas",
    rateClick.replies.some((r) => String(r).includes("⭐")),
    JSON.stringify(rateClick.replies),
  );
  check(
    "sin DM de reseña",
    openerMember.dms.length === dmsBefore,
    `got ${openerMember.dms.length} vs ${dmsBefore}`,
  );

  const { ticket: skipTicket, channel: skipChannel } =
    await openReviewTicket();
  pushUserMessage(skipChannel, staffMember, "Otra ayuda");
  await closeWithStore(skipChannel, skipTicket.id, adminMember);
  const skipClick = await emitInteraction({
    customId: `review-skip:${skipTicket.id}`,
    member: openerMember,
    channel: skipChannel,
    channelId: skipChannel.id,
    isButton: () => true,
  });
  const skipAfter = await prisma.ticket.findUnique({
    where: { id: skipTicket.id },
  });
  check(
    "skip del usuario cierra sin reseña",
    skipAfter?.status === "CLOSED",
    `got ${skipAfter?.status}`,
  );
  const skipReviews = await prisma.ticketReview.count({
    where: { ticketId: skipTicket.id },
  });
  check("sin reseña tras skip", skipReviews === 0, `got ${skipReviews}`);
  check(
    "reply de skip",
    skipClick.replies.some((r) => String(r).includes("sin reseña")),
    JSON.stringify(skipClick.replies),
  );

  const { ticket: forceTicket, channel: forceChannel } =
    await openReviewTicket();
  pushUserMessage(forceChannel, staffMember, "Ayuda para forzar");
  await closeWithStore(forceChannel, forceTicket.id, adminMember);
  const staffRetry = await closeTicketViaConfirm(staffMember, forceChannel);
  const forceAfterStaff = await prisma.ticket.findUnique({
    where: { id: forceTicket.id },
  });
  check(
    "staff no puede forzar el cierre",
    forceAfterStaff?.status !== "CLOSED",
    `got ${forceAfterStaff?.status}`,
  );
  check(
    "aviso de esperar reseña o admin",
    staffRetry.confirm.replies.some((r) => r.includes("admin")),
    JSON.stringify(staffRetry.confirm.replies),
  );
  const adminForce = await closeTicketViaConfirm(adminMember, forceChannel);
  const forceAfterAdmin = await prisma.ticket.findUnique({
    where: { id: forceTicket.id },
  });
  check(
    "admin fuerza el cierre sin reseña",
    forceAfterAdmin?.status === "CLOSED",
    `got ${forceAfterAdmin?.status}`,
  );
  const forceReviews = await prisma.ticketReview.count({
    where: { ticketId: forceTicket.id },
  });
  check("sin reseña en el forzado", forceReviews === 0, `got ${forceReviews}`);

  const forceBtn = await emitInteraction({
    customId: `review-force:${skipTicket.id}`,
    member: staffMember,
    channel: skipChannel,
    channelId: skipChannel.id,
    isButton: () => true,
  });
  check(
    "staff normal rechazado en boton Forzar cierre",
    forceBtn.replies.some((r) => r.includes("admin")),
    JSON.stringify(forceBtn.replies),
  );

  const { ticket: multiTicket, channel: multiChannel } =
    await openReviewTicket();
  pushUserMessage(multiChannel, staffMember, "Ayuda de Staff Uno");
  pushUserMessage(multiChannel, adminMember, "Ayuda de Admin");
  await closeWithStore(multiChannel, multiTicket.id, adminMember);
  const multiSurvey = multiChannel.sent.find((s: any) =>
    s.payload.components?.some((row: any) =>
      row.components?.some(
        (c: any) => String(c.data?.custom_id ?? "").startsWith("review-pick:"),
      ),
    ),
  );
  check(
    "selector para elegir staff con varios participantes",
    Boolean(multiSurvey),
  );
  await emitInteraction({
    customId: `review-pick:${multiTicket.id}`,
    values: [adminMember.id],
    member: openerMember,
    channel: multiChannel,
    channelId: multiChannel.id,
    isStringSelectMenu: () => true,
  });
  const ratePick = await emitInteraction({
    customId: `review-rate:${multiTicket.id}:${adminMember.id}:5`,
    member: openerMember,
    channel: multiChannel,
    channelId: multiChannel.id,
    isButton: () => true,
  });
  const multiReview = await prisma.ticketReview.findUnique({
    where: {
      ticketId_staffId: {
        ticketId: multiTicket.id,
        staffId: adminMember.id,
      },
    },
  });
  check(
    "reseña va al staff elegido por el usuario",
    multiReview?.rating === 5,
    JSON.stringify(multiReview),
  );
  const multiAfter = await prisma.ticket.findUnique({
    where: { id: multiTicket.id },
  });
  check(
    "ticket cerrado tras elegir y calificar",
    multiAfter?.status === "CLOSED",
    `got ${multiAfter?.status}`,
  );
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { reviewEnabled: false },
  });
}

async function secAudit() {
  console.log("=== AUDIT ===");
  const audits = await prisma.auditLog.findMany({
    where: { guildId: GUILD_ID },
  });
  check(
    "audit de apertura",
    audits.some((a) => a.action === "TICKET_OPENED"),
  );
}

async function secEconomiaSeed() {
  console.log("=== ECONOMIA: SEED ===");
  const seedResult = await economyService.seedDefaults(GUILD_ID);
  check("seed ok", seedResult.ok === true, JSON.stringify(seedResult));
  check("seed juegos", seedResult.games === 10, `got ${seedResult.games}`);
  check("seed trabajos", seedResult.jobs === 6, `got ${seedResult.jobs}`);
  check("seed negocios", seedResult.businesses === 5, `got ${seedResult.businesses}`);
  check("seed peces", seedResult.fish === 10, `got ${seedResult.fish}`);
  check("seed items", seedResult.items === 4, `got ${seedResult.items}`);
  check("seed trivia", seedResult.trivia >= 5, `got ${seedResult.trivia}`);
  const seedAgain = await economyService.seedDefaults(GUILD_ID);
  check(
    "seed idempotente",
    seedAgain.items === 0 && seedAgain.trivia === 0,
    JSON.stringify(seedAgain),
  );
}

async function secEconomiaLedger() {
  console.log("=== ECONOMIA: LEDGER ===");
  const daily1 = await dailyService.claim(GUILD_ID, OPENER_ID);
  check("daily ok", daily1.ok === true, daily1.message);
  const daily2 = await dailyService.claim(GUILD_ID, OPENER_ID);
  check("daily doble rechazado", daily2.ok === false, daily2.message);
  const work1 = await workService.work(GUILD_ID, OPENER_ID);
  check("work ok", work1.ok === true, work1.message);
  const work2 = await workService.work(GUILD_ID, OPENER_ID);
  check("work cooldown", work2.ok === false, work2.message);
  await economyService.grant(GUILD_ID, OPENER_ID, 1000, "COINS", "ADMIN_GRANT", {
    reason: "sim",
  });
  const transfer = await economyService.transfer(
    OPENER_ID,
    ADMIN_ID,
    GUILD_ID,
    1000,
  );
  check("transfer ok", transfer.amount === 1000, JSON.stringify(transfer));
  check("transfer impuesto 2%", transfer.tax === 20, `got ${transfer.tax}`);
  const taxRow = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, type: "TAX", userId: null },
  });
  check("fila TAX con userId null", Boolean(taxRow), JSON.stringify(taxRow));
  const senderAfter = await prisma.economyUser.findUnique({
    where: { guildId_userId: { guildId: GUILD_ID, userId: OPENER_ID } },
  });
  const transferOut = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, userId: OPENER_ID, type: "TRANSFER_OUT" },
    orderBy: { createdAt: "desc" },
  });
  check(
    "balanceAfter TRANSFER_OUT consistente",
    transferOut?.balanceAfter === senderAfter?.wallet,
    JSON.stringify({ tx: transferOut, user: senderAfter?.wallet }),
  );
  const receiver = await prisma.economyUser.findUnique({
    where: { guildId_userId: { guildId: GUILD_ID, userId: ADMIN_ID } },
  });
  const transferIn = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, userId: ADMIN_ID, type: "TRANSFER_IN" },
    orderBy: { createdAt: "desc" },
  });
  check(
    "balanceAfter TRANSFER_IN consistente",
    transferIn?.balanceAfter === receiver?.wallet,
    JSON.stringify({ tx: transferIn, user: receiver?.wallet }),
  );
}

async function secEconomiaShop() {
  console.log("=== ECONOMIA: SHOP ===");
  await economyService.grant(GUILD_ID, OPENER_ID, 5000, "COINS", "ADMIN_GRANT", {
    reason: "sim_shop",
  });
  const shopRows = await shopService.list(GUILD_ID);
  const consumable = shopRows.find(
    ({ item }) => item.category === "CONSUMABLE",
  );
  check("item consumable sembrado", Boolean(consumable), JSON.stringify(shopRows.map((r) => r.item.name)));
  const buyResult = await shopService.buy(
    guildRef,
    openerMember,
    consumable!.item.id,
    2,
  );
  check("comprar consumable ok", buyResult.ok === true, buyResult.message);
  const inventoryAfterBuy = await prisma.economyInventory.findUnique({
    where: {
      guildId_userId_itemId: {
        guildId: GUILD_ID,
        userId: OPENER_ID,
        itemId: consumable!.item.id,
      },
    },
  });
  check(
    "inventario 2x",
    inventoryAfterBuy?.quantity === 2,
    `got ${inventoryAfterBuy?.quantity}`,
  );
  const useResult = await shopService.use(GUILD_ID, OPENER_ID, consumable!.item.id);
  check("usar item ok", useResult.ok === true, useResult.message);
  const inventoryAfterUse = await prisma.economyInventory.findUnique({
    where: {
      guildId_userId_itemId: {
        guildId: GUILD_ID,
        userId: OPENER_ID,
        itemId: consumable!.item.id,
      },
    },
  });
  check(
    "inventario 1x tras usar",
    inventoryAfterUse?.quantity === 1,
    `got ${inventoryAfterUse?.quantity}`,
  );
  const sellResult = await shopService.sell(GUILD_ID, OPENER_ID, consumable!.item.id, 1);
  check("vender item ok", sellResult.ok === true, sellResult.message);
  const roleItem = await prisma.economyItem.create({
    data: {
      guildId: GUILD_ID,
      name: "Rol Sim Dev",
      priceCoins: 100,
      priceGems: 0,
      sellPrice: 0,
      rarity: "RARE",
      category: "ROLE",
      roleId: DEV_ROLE_ID,
      maxOwned: 1,
    },
  });
  const roleBuy = await shopService.buy(guildRef, openerMember, roleItem.id, 1);
  check("comprar item ROLE ok", roleBuy.ok === true, roleBuy.message);
  check(
    "rol asignado al comprar",
    openerMember.roles.cache.has(DEV_ROLE_ID),
    `roles: ${[...openerMember.roles.cache.keys()].join(",")}`,
  );
}

async function secMinijuegos() {
  console.log("=== ECONOMIA: MINIJUEGOS ===");
  const wagerBefore = await prisma.economyTransaction.count({
    where: { guildId: GUILD_ID, type: "GAME_WAGER" },
  });
  const gameStart = await startMinigame("HIGHERLOWER", 100);
  check(
    "minijuego crea mensaje",
    gameStart.replies.length >= 1,
    JSON.stringify(gameStart.replies),
  );
  const session = await prisma.gameSession.findFirst({
    where: {
      guildId: GUILD_ID,
      userId: OPENER_ID,
      game: "HIGHERLOWER",
      status: "ACTIVE",
    },
    orderBy: { createdAt: "desc" },
  });
  check("sesion HIGHERLOWER activa", Boolean(session), JSON.stringify(session));
  const wagerAfter = await prisma.economyTransaction.count({
    where: { guildId: GUILD_ID, type: "GAME_WAGER" },
  });
  check("GAME_WAGER debitado", wagerAfter === wagerBefore + 1, `${wagerBefore} -> ${wagerAfter}`);
  const cashout = await emitInteraction({
    customId: `minigame:${session!.id}:cashout`,
    member: openerMember,
    channel: panelChannel,
    channelId: panelChannel.id,
    isButton: () => true,
  });
  const winTx = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, userId: OPENER_ID, type: "GAME_WIN" },
    orderBy: { createdAt: "desc" },
  });
  check("GAME_WIN registrado", Boolean(winTx), JSON.stringify(winTx));
  check(
    "payout al menos la apuesta",
    (winTx?.amount ?? 0) >= 100,
    `got ${winTx?.amount}`,
  );
  const finishedSession = await prisma.gameSession.findUnique({
    where: { id: session!.id },
  });
  check("sesion FINISHED", finishedSession?.status === "FINISHED", finishedSession?.status);
  const doubleClick = await emitInteraction({
    customId: `minigame:${session!.id}:cashout`,
    member: openerMember,
    channel: panelChannel,
    channelId: panelChannel.id,
    isButton: () => true,
  });
  check(
    "doble click rechazado",
    doubleClick.replies.some((r) => r.includes("termino")),
    JSON.stringify(doubleClick.replies),
  );
  const lossStart = await startMinigame("HIGHERLOWER", 100);
  const lossSession = await prisma.gameSession.findFirst({
    where: {
      guildId: GUILD_ID,
      userId: OPENER_ID,
      game: "HIGHERLOWER",
      status: "ACTIVE",
    },
    orderBy: { createdAt: "desc" },
  });
  check("sesion para perder activa", Boolean(lossSession), JSON.stringify(lossStart.replies));
  await prisma.gameSession.update({
    where: { id: lossSession!.id },
    data: { state: { card: 12, guesses: 0 } as never },
  });
  for (let attempt = 0; attempt < 5; attempt++) {
    await emitInteraction({
      customId: `minigame:${lossSession!.id}:higher`,
      member: openerMember,
      channel: panelChannel,
      channelId: panelChannel.id,
      isButton: () => true,
    });
    const after = await prisma.gameSession.findUnique({
      where: { id: lossSession!.id },
    });
    if (after?.status !== "ACTIVE") break;
  }
  const lossRecord = await prisma.gameRecord.findFirst({
    where: {
      guildId: GUILD_ID,
      userId: OPENER_ID,
      game: "HIGHERLOWER",
      net: { lt: 0 },
    },
    orderBy: { createdAt: "desc" },
  });
  check("perdida registrada (net < 0)", Boolean(lossRecord), JSON.stringify(lossRecord));
}

async function secNegocios() {
  console.log("=== ECONOMIA: NEGOCIOS ===");
  const businessDef = await prisma.economyBusinessDefinition.findFirst({
    where: { guildId: GUILD_ID, name: "Puesto de limonada" },
  });
  check("definicion de negocio sembrada", Boolean(businessDef), JSON.stringify(businessDef));
  await economyService.grant(GUILD_ID, OPENER_ID, 50000, "COINS", "ADMIN_GRANT", {
    reason: "sim_business",
  });
  const buyMessage = await businessService.buy(GUILD_ID, OPENER_ID, businessDef!.id);
  check("negocio comprado", buyMessage.includes("Compraste"), buyMessage);
  const upgradeMessage = await businessService.upgrade(GUILD_ID, OPENER_ID, businessDef!.id);
  check("negocio mejorado a nivel 2", upgradeMessage.includes("nivel 2"), upgradeMessage);
  const owner = await prisma.economyUser.findUnique({
    where: { guildId_userId: { guildId: GUILD_ID, userId: OPENER_ID } },
  });
  await prisma.economyBusiness.updateMany({
    where: { guildId: GUILD_ID, ownerId: owner!.id },
    data: { nextPayoutAt: new Date(Date.now() - 5000) },
  });
  const sweep = await businessService.sweep(GUILD_ID, OPENER_ID);
  check(
    "sweep paga atrasado",
    sweep.total >= 80,
    JSON.stringify(sweep),
  );
  const payoutTx = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, type: "BUSINESS_PAYOUT" },
    orderBy: { createdAt: "desc" },
  });
  check("BUSINESS_PAYOUT registrado", Boolean(payoutTx), JSON.stringify(payoutTx));
}

async function secLeaderboard() {
  console.log("=== ECONOMIA: LEADERBOARD ===");
  const leaderboard = await economyService.getLeaderboard(GUILD_ID, "wallet", 5);
  check("leaderboard con jugadores", leaderboard.length > 0, JSON.stringify(leaderboard));
  const topWeekly = await leaderboardService.top(GUILD_ID, "WEEKLY", "wallet", 5);
  check("top semanal con actividad", topWeekly.length > 0, JSON.stringify(topWeekly));
}

async function secRetencion() {
  console.log("=== RETENCION: LOGROS, MISIONES, SORTEOS ===");
  await achievementService.seed(GUILD_ID);
  const reseeded = await achievementService.seed(GUILD_ID);
  check("logros siembra idempotente", reseeded.created === 0, `got ${reseeded.created}`);
  const catalog = await achievementService.list(GUILD_ID);
  check("catalogo logros 10", catalog.length === 10, `got ${catalog.length}`);

  const quests = await dailyQuestService.ensureToday(GUILD_ID);
  check("misiones de hoy 5", quests.length === 5, `got ${quests.length}`);
  const questsAgain = await dailyQuestService.ensureToday(GUILD_ID);
  check("misiones idempotente", questsAgain.length === 5, `got ${questsAgain.length}`);

  const now = new Date();
  const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  await prisma.memberActivityDay.upsert({
    where: { guildId_userId_dayKey: { guildId: GUILD_ID, userId: OPENER_ID, dayKey } },
    create: { guildId: GUILD_ID, userId: OPENER_ID, dayKey, messageCount: 40 },
    update: { messageCount: 40 },
  });
  await prisma.memberStats.upsert({
    where: { guildId_userId: { guildId: GUILD_ID, userId: OPENER_ID } },
    create: { guildId: GUILD_ID, userId: OPENER_ID, totalMessages: 100, longestStreak: 7 },
    update: { totalMessages: 100, longestStreak: 7 },
  });
  const messagesQuest = quests.find((q) => q.type === "MESSAGES");
  const claim = await dailyQuestService.claim(GUILD_ID, OPENER_ID, messagesQuest!.id);
  check("reclamar mision MESSAGES", claim.ok === true, claim.message);
  const questReward = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, userId: OPENER_ID, type: "QUEST_REWARD" },
  });
  check("ledger QUEST_REWARD", Boolean(questReward), JSON.stringify(questReward));
  const claimAgain = await dailyQuestService.claim(GUILD_ID, OPENER_ID, messagesQuest!.id);
  check("mision doble rechazada", claimAgain.ok === false, claimAgain.message);

  for (let index = 0; index < 3; index += 1) {
    await prisma.gameRecord.create({
      data: {
        guildId: GUILD_ID,
        userId: OPENER_ID,
        game: "sim",
        bet: 100,
        payout: index < 2 ? 250 : 0,
        net: index < 2 ? 150 : -100,
      },
    });
  }
  await prisma.economyTransaction.create({
    data: {
      guildId: GUILD_ID,
      userId: OPENER_ID,
      type: "DAILY",
      amount: 100,
      balanceAfter: 0,
    },
  });
  for (let index = 0; index < 2; index += 1) {
    await prisma.economyTransaction.create({
      data: {
        guildId: GUILD_ID,
        userId: OPENER_ID,
        type: "WORK",
        amount: 50,
        balanceAfter: 0,
      },
    });
  }
  const questsToday = await dailyQuestService.ensureToday(GUILD_ID);
  const pendingQuests = questsToday.filter((row) => row.id !== messagesQuest!.id);
  check(
    "quedan 4 misiones por reclamar",
    pendingQuests.length === 4,
    `got ${pendingQuests.length}`,
  );
  let perfectDayClaim: Awaited<ReturnType<typeof dailyQuestService.claim>> | null = null;
  for (const row of pendingQuests) {
    const result = await dailyQuestService.claim(GUILD_ID, OPENER_ID, row.id);
    if (result.rewardCoins && result.rewardCoins > row.rewardCoins) {
      perfectDayClaim = result;
    }
  }
  check(
    "la ultima mision paga el bonus de dia perfecto",
    perfectDayClaim?.message.includes("Dia perfecto") === true,
    perfectDayClaim?.message,
  );
  const bonusRows = await prisma.economyTransaction.count({
    where: { guildId: GUILD_ID, userId: OPENER_ID, type: "QUEST_REWARD", amount: 750 },
  });
  check("bonus dia perfecto en ledger", bonusRows === 1, `got ${bonusRows}`);
  const bonusAgain = await dailyQuestService.claimPerfectDay(GUILD_ID, OPENER_ID);
  check("el bonus no se paga dos veces", bonusAgain.ok === false, bonusAgain.message);
  const bonusRowsAfter = await prisma.economyTransaction.count({
    where: { guildId: GUILD_ID, userId: OPENER_ID, type: "QUEST_REWARD", amount: 750 },
  });
  check("el bonus queda en una sola fila", bonusRowsAfter === 1, `got ${bonusRowsAfter}`);
  const bonusPending = await dailyQuestService.claimPerfectDay(GUILD_ID, ADMIN_ID);
  check("sin las 5 misiones no hay bonus", bonusPending.ok === false, bonusPending.message);

  const unlocks = await achievementService.checkUnlocks(GUILD_ID, OPENER_ID);
  check("logros desbloqueados", unlocks.length >= 2, `got ${unlocks.length}`);
  const unlocksAgain = await achievementService.checkUnlocks(GUILD_ID, OPENER_ID);
  check("logros sin duplicados", unlocksAgain.length === 0, `got ${unlocksAgain.length}`);
  const achievementReward = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, userId: OPENER_ID, type: "ACHIEVEMENT_REWARD" },
  });
  check("ledger ACHIEVEMENT_REWARD", Boolean(achievementReward), JSON.stringify(achievementReward));

  const created = await giveawayService.create(GUILD_ID, {
    channelId: panelChannel.id,
    prizeType: "COINS",
    prizeValue: 100,
    winners: 1,
    durationMs: 60_000,
  });
  check("sorteo creado", created.ok === true, JSON.stringify(created));
  const row = created.giveaway;
  const rowStored = row ? await prisma.guildGiveaway.findUnique({ where: { id: row.id } }) : null;
  check("sorteo publicado (messageId)", Boolean(rowStored?.messageId), JSON.stringify(rowStored));
  const join1 = await giveawayService.join(GUILD_ID, row!.id, OPENER_ID);
  const join2 = await giveawayService.join(GUILD_ID, row!.id, ADMIN_ID);
  check("participantes suman", join1.ok && join2.ok, JSON.stringify({ join1, join2 }));
  await prisma.guildGiveaway.update({
    where: { id: row!.id },
    data: { endsAt: new Date(Date.now() - 1000) },
  });
  const sweep = await giveawayService.sweep();
  check("sweep sorteo", sweep.drawn === 1, JSON.stringify(sweep));
  const after = await prisma.guildGiveaway.findUnique({ where: { id: row!.id } });
  check("sorteo DRAWN", after?.status === "DRAWN", JSON.stringify(after));
  const prizeTx = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, type: "GIVEAWAY_PRIZE" },
  });
  check("ledger GIVEAWAY_PRIZE", Boolean(prizeTx), JSON.stringify(prizeTx));
  const giveawayList = await giveawayService.list(GUILD_ID);
  check("historial sorteos", giveawayList.length >= 1, `got ${giveawayList.length}`);
}

async function secBackups() {
  console.log("=== BACKUPS: CAPTURA, RESTORE, CLONADO ===");
  const capConfig = await backupService.capture(guildRef, {
    components: ["config"],
    label: "sim-config",
  });
  check("captura config ok", capConfig.ok === true, JSON.stringify(capConfig));
  const rowConfig = await prisma.guildBackup.findUnique({
    where: { id: capConfig.backupId! },
  });
  check(
    "backup guarda structureJson",
    Boolean(rowConfig?.structureJson && rowConfig.structureJson.includes("guild")),
    rowConfig?.structureJson?.slice(0, 100),
  );

  const capFull = await backupService.capture(guildRef, {
    components: ["roles", "channels", "perms", "config"],
    label: "sim-full",
    includeMessages: true,
  });
  check("captura completa ok", capFull.ok === true, JSON.stringify(capFull));
  const rowFull = await prisma.guildBackup.findUnique({
    where: { id: capFull.backupId! },
    include: { assets: true },
  });
  const parsed = JSON.parse(rowFull?.structureJson ?? "{}");
  check("snapshot roles", Array.isArray(parsed.roles) && parsed.roles.length >= 3, `got ${parsed.roles?.length}`);
  check("snapshot canales", Array.isArray(parsed.channels) && parsed.channels.length >= 4, `got ${parsed.channels?.length}`);
  check("includeMessages marcado", rowFull?.includeMessages === true, String(rowFull?.includeMessages));

  const schedule = await backupService.createSchedule(GUILD_ID, {
    cron: "0 6 * * *",
    components: ["roles", "channels", "config"],
    keepLast: 3,
  });
  check("schedule creado", schedule.ok === true, JSON.stringify(schedule));
  const schedules = await backupService.listSchedules(GUILD_ID);
  check("schedule listado", schedules.length === 1, `got ${schedules.length}`);
  check("isCronDue matchea", isCronDue("0 6 * * *", new Date(2026, 0, 15, 6, 0)) === true);
  const runSchedule = await backupScheduleService.runSchedule(GUILD_ID, schedule.id!);
  check("run schedule ok", runSchedule.ok === true, JSON.stringify(runSchedule));

  const restore = await backupService.restore(guildRef, rowFull!);
  check("restore ok", restore.ok === true, JSON.stringify(restore));
  check("restore roles creados", (restore.createdRoles ?? 0) >= 3, `got ${restore.createdRoles}`);
  check("restore canales creados", (restore.createdChannels ?? 0) >= 1, `got ${restore.createdChannels}`);
  check("restore mensajes > 0", (restore.messagesRestored ?? 0) > 0, `got ${restore.messagesRestored}`);

  const clone = await backupService.cloneToGuild(rowFull!, targetGuildRef);
  check("clonado ok", clone.ok === true, JSON.stringify(clone));
  check("clonado roles", (clone.createdRoles ?? 0) >= 3, `got ${clone.createdRoles}`);
  check("clonado canales", (clone.createdChannels ?? 0) >= 1, `got ${clone.createdChannels}`);
  check("clonado renombrado", clone.renamed === true, String(clone.renamed));
}

async function secSistemas() {
  console.log("=== SISTEMAS NUEVOS: XP, AUTOMOD, TAGS, ENCUESTAS, APELACIONES, CONTADORES ===");
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: {
      xpEnabled: true,
      xpCooldownSec: 1,
      automodEnabled: true,
    },
  });

  const xpStats = await prisma.memberStats.upsert({
    where: { guildId_userId: { guildId: GUILD_ID, userId: OPENER_ID } },
    update: {},
    create: { guildId: GUILD_ID, userId: OPENER_ID },
  });
  const levelBefore = xpStats.level;
  const levelRole = makeRole(nextId("role"), "Nivel 2");
  await prisma.levelRole.create({
    data: { guildId: GUILD_ID, roleId: levelRole.id, level: 2 },
  });
  for (let i = 0; i < 10; i++) {
    const msg = makeMessage(panelChannel, { content: `mensaje de xp ${i}` }, {
      id: OPENER_ID,
      displayName: "Shadow",
      username: "Shadow",
      displayAvatarURL: () => "",
    });
    msg.member = openerMember;
    await xpService.onMessage(msg);
    if (i < 9) await wait(1100);
  }
  const xpAfter = await prisma.memberStats.findUnique({
    where: { guildId_userId: { guildId: GUILD_ID, userId: OPENER_ID } },
  });
  check("xp acumulada", (xpAfter?.xp ?? 0) > 0, `xp ${xpAfter?.xp}`);
  check(
    "subio de nivel con 10 mensajes",
    (xpAfter?.level ?? 1) > levelBefore,
    `level ${xpAfter?.level} vs ${levelBefore}`,
  );
  const levelAudit = await prisma.auditLog.findFirst({
    where: { guildId: GUILD_ID, action: "LEVEL_ROLE_ASSIGNED" },
  });
  check(
    "rol de nivel asignado al subir",
    Boolean(levelAudit) && openerMember.roles.cache.has(levelRole.id),
    JSON.stringify(levelAudit),
  );
  const rank = await xpService.rank(GUILD_ID, OPENER_ID);
  check("rank devuelve posicion", rank !== null && rank.position >= 1, JSON.stringify(rank));
  const top = await xpService.leaderboard(GUILD_ID, 5);
  check("leaderboard con 1 entrada", top.length >= 1, `got ${top.length}`);

  await prisma.automodRule.create({
    data: {
      guildId: GUILD_ID,
      kind: "WORD",
      pattern: "banana, cebolla",
      action: "DELETE",
      enabled: true,
    },
  });
  const badMsg = makeMessage(panelChannel, { content: "detesto la banana" }, {
    id: OPENER_ID,
    displayName: "Shadow",
    username: "Shadow",
    displayAvatarURL: () => "",
  });
  badMsg.member = openerMember;
  badMsg.delete = async () => {
    badMsg.deleted = true;
  };
  await automodService.onMessage(badMsg);
  const automodAudit = await prisma.auditLog.findFirst({
    where: { guildId: GUILD_ID, action: "AUTOMOD_ACTION" },
  });
  check(
    "automod detecta palabra y elimina",
    Boolean(automodAudit) && badMsg.deleted === true,
    JSON.stringify(automodAudit),
  );
  const cleanMsg = makeMessage(panelChannel, { content: "todo tranquilo" }, {
    id: OPENER_ID,
    displayName: "Shadow",
    username: "Shadow",
    displayAvatarURL: () => "",
  });
  cleanMsg.member = openerMember;
  cleanMsg.delete = async () => {
    cleanMsg.deleted = true;
  };
  await automodService.onMessage(cleanMsg);
  check("automod no toca mensaje limpio", cleanMsg.deleted !== true);

  const tagCreate = await tagService.create(
    GUILD_ID,
    adminMember,
    "reglas",
    "No spam y respeta a los demas.",
  );
  check("tag creado por admin", tagCreate.ok === true, tagCreate.error);
  const tagGet = await tagService.get(GUILD_ID, "reglas");
  check(
    "tag recuperable por nombre",
    tagGet.ok === true && tagGet.content?.includes("No spam"),
    JSON.stringify(tagGet),
  );
  const tagRows = await prisma.guildTag.findMany({ where: { guildId: GUILD_ID } });
  check("tag con usageCount 1", tagRows[0]?.usageCount === 1, `got ${tagRows[0]?.usageCount}`);
  const tagDenied = await tagService.create(
    GUILD_ID,
    openerMember,
    "otro",
    "sin permisos",
  );
  check("tag negado a no-admin", tagDenied.ok === false, tagDenied.error);

  const poll = await pollService.create(guildRef, {
    channelId: announcementChannel.id,
    question: "Te gusta el sim?",
    options: ["Si", "No"],
    durationMinutes: 60,
    createdById: ADMIN_ID,
  });
  check("encuesta creada", poll.ok === true && Boolean(poll.poll), poll.error);
  const voteResult = await pollService.vote(poll.poll!.id, OPENER_ID, 0);
  check("voto registrado", voteResult.ok === true, voteResult.message);
  const duplicateVote = await pollService.vote(poll.poll!.id, OPENER_ID, 1);
  check("voto duplicado cambia opcion", duplicateVote.ok === true, duplicateVote.message);
  await prisma.poll.update({
    where: { id: poll.poll!.id },
    data: { endsAt: new Date(Date.now() - 1000) },
  });
  const sweepResult = await pollService.sweep();
  check("sweep cierra encuesta", sweepResult.closed >= 1, `got ${sweepResult.closed}`);
  const pollRow = await prisma.poll.findUnique({ where: { id: poll.poll!.id } });
  check("encuesta CLOSED", pollRow?.status === "CLOSED", `got ${pollRow?.status}`);
  const resultsPosted = announcementChannel.sent.some(
    (s: any) =>
      String(JSON.stringify(s.payload.embeds ?? "")).includes("Resultados"),
  );
  check("resultados publicados en canal", resultsPosted);

  await prisma.warn.create({
    data: {
      guildId: GUILD_ID,
      userId: OPENER_ID,
      moderatorId: ADMIN_ID,
      reason: "Spam en el chat",
    },
  });
  const appeal = await appealService.openAppeal(
    guildRef,
    openerMember,
    "WARN",
    null,
    "Fue un error, no vuelve a pasar.",
  );
  check("apelacion registrada", appeal.ok === true, appeal.message);
  const appealRow = await prisma.appeal.findFirst({
    where: { guildId: GUILD_ID, userId: OPENER_ID },
  });
  check("apelacion PENDING", appealRow?.status === "PENDING", JSON.stringify(appealRow));
  const appealReason = await prisma.ticketReason.findFirst({
    where: { guildId: GUILD_ID, label: "Apelacion" },
  });
  check("razon de apelacion auto-creada", Boolean(appealReason));
  const appealTicket = await prisma.ticket.findFirst({
    where: { guildId: GUILD_ID, reasonId: appealReason?.id },
    orderBy: { createdAt: "desc" },
  });
  check("ticket interno de apelacion abierto", Boolean(appealTicket));
  const pendingAgain = await appealService.hasPending(GUILD_ID, OPENER_ID);
  check("apelacion pendiente detectada", pendingAgain === true);
  const decide = await appealService.decide(GUILD_ID, appealRow!.id, ADMIN_ID, "APPROVED");
  check("apelacion decidida", decide.ok === true, decide.error);
  const appealDecided = await prisma.appeal.findUnique({ where: { id: appealRow!.id } });
  check(
    "apelacion APPROVED con decidido por",
    appealDecided?.status === "APPROVED" && appealDecided?.decidedById === ADMIN_ID,
    JSON.stringify(appealDecided),
  );
  const appealChannel = appealTicket ? channels.get(appealTicket.channelId) : undefined;
  if (appealChannel) {
    await closeTicketViaConfirm(adminMember, appealChannel);
  }

  const counterSetup = await voiceCounterService.setup(GUILD_ID, [
    { label: "Miembros", counterType: "MEMBERS" },
    { label: "Staff", counterType: "ROLE", roleId: ADMIN_ROLE_ID },
  ]);
  check("contadores creados", counterSetup.ok === true && counterSetup.created === 2, JSON.stringify(counterSetup));
  const counterRows = await prisma.voiceCounter.findMany({
    where: { guildId: GUILD_ID },
  });
  check("contadores en DB", counterRows.length === 2, `got ${counterRows.length}`);
  check(
    "contador tipo ROLE con rol",
    counterRows.some((row) => row.counterType === "ROLE" && row.roleId === ADMIN_ROLE_ID),
  );
  await voiceCounterService.syncGuild(GUILD_ID);
  const counterChannel = channels.get(counterSetup.channelIds?.[0] ?? "");
  check(
    "nombre del canal con contador",
    Boolean(counterChannel) && String(counterChannel.name ?? "").includes("Miembros:"),
    JSON.stringify(counterChannel?.name),
  );
  const removed = await voiceCounterService.remove(
    GUILD_ID,
    counterSetup.channelIds?.[0] ?? "",
  );
  check("contador eliminado", removed.ok === true);
  const counterAfter = await prisma.voiceCounter.count({ where: { guildId: GUILD_ID } });
  check("contador borrado de DB", counterAfter === 1, `got ${counterAfter}`);

  const giveawayReq = await giveawayService.create(GUILD_ID, {
    channelId: announcementChannel.id,
    prizeType: "COINS",
    prizeValue: 100,
    durationMs: 3600_000,
    requiredRoleId: STAFF_ROLE_ID,
    minLevel: 5,
  });
  check("sorteo con requisitos creado", giveawayReq.ok === true, giveawayReq.error);
  const joinDenied = await giveawayService.join(
    GUILD_ID,
    giveawayReq.giveaway!.id,
    OPENER_ID,
  );
  check(
    "join negado sin cumplir requisitos",
    joinDenied.ok === false && String(joinDenied.error ?? "").includes("rol"),
    JSON.stringify(joinDenied),
  );
  openerMember.roles.cache.set(STAFF_ROLE_ID, roles.get(STAFF_ROLE_ID));
  const joinLevel = await giveawayService.join(
    GUILD_ID,
    giveawayReq.giveaway!.id,
    OPENER_ID,
  );
  check(
    "join negado por nivel insuficiente",
    joinLevel.ok === false && String(joinLevel.error ?? "").includes("nivel"),
    JSON.stringify(joinLevel),
  );
  await prisma.memberStats.update({
    where: { guildId_userId: { guildId: GUILD_ID, userId: OPENER_ID } },
    data: { level: 8 },
  });
  const joinOk = await giveawayService.join(
    GUILD_ID,
    giveawayReq.giveaway!.id,
    OPENER_ID,
  );
  check("join ok con requisitos cumplidos", joinOk.ok === true, JSON.stringify(joinOk));
  await prisma.guildGiveaway.deleteMany({ where: { guildId: GUILD_ID } });
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { xpEnabled: false, automodEnabled: false },
  });
}

async function secBienvenida() {
  console.log("=== BIENVENIDA (CARD) ===");
  const welcomeChannel = makeTextChannel(nextId("ch"), "bienvenidas");
  const welcomeFields = {
    welcomeEnabled: true,
    welcomeChannelId: welcomeChannel.id,
    welcomeIgnoreBots: true,
    welcomeStyle: "CARD",
    welcomeServerMessage: "Bienvenido {{userMention}} a {{server}}! Ya somos {{members}}.",
    welcomeCardJson: {
      showAvatar: true,
      avatarBorderColor: "#5865F2",
      avatarBorderWidth: 3,
      avatarSize: 96,
      font: "POPPINS",
      textColor: "#ffffff",
      backgroundColor: "#1e1f29",
      backgroundImageUrl: "",
      overlayColor: "#000000",
      overlayOpacity: 35,
      title: "WELCOME",
      subtitle: "Gracias por unirte a {{server}}",
      showUsernameLine: true,
      width: 800,
      height: 450,
    } as any,
  };
  await prisma.guild.upsert({
    where: { id: GUILD_ID },
    update: welcomeFields as any,
    create: { id: GUILD_ID, ...(welcomeFields as any) },
  });
  const newbie = makeMember(nextId("u"), "Nuevo Miembro");
  newbie.user.username = "nuevo_miembro";
  mockClient.emit(Events.GuildMemberAdd, newbie);
  await wait(400);
  const sentWelcome = welcomeChannel.sent;
  check("bienvenida enviada al canal", sentWelcome.length === 1, `got ${sentWelcome.length}`);
  const welcomePayload = sentWelcome[0]?.payload;
  const welcomeFile = (welcomePayload?.files ?? [])[0];
  check(
    "bienvenida con tarjeta PNG",
    Boolean(welcomeFile) && String(welcomeFile?.name).endsWith(".png"),
    JSON.stringify((welcomePayload?.files ?? []).map((f: any) => f.name)),
  );
  check(
    "CARD manda PNG y mencion",
    Boolean(welcomeFile) &&
      String(welcomePayload?.content ?? "").includes("<@"),
    String(welcomePayload?.content),
  );
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { welcomeEnabled: false },
  });
}

async function secDespedida() {
  console.log("=== DESPEDIDA (EMBED) ===");
  const goodbyeChannel = makeTextChannel(nextId("ch"), "despedidas");
  const goodbyeFields = {
    goodbyeEnabled: true,
    goodbyeChannelId: goodbyeChannel.id,
    goodbyeIgnoreBots: true,
    goodbyeStyle: "EMBED",
    goodbyeMessage: "{{user}} abandono {{server}}. Quedan {{members}} miembros.",
    goodbyeEmbedJson: {
      color: "#f47fff",
      authorName: "Central Dev",
      title: "Adios, {{username}}",
      description: "Esperamos que vuelvas pronto a {{server}}.",
      footerText: "{{server}}",
      timestamp: true,
      fields: [],
    } as any,
  };
  await prisma.guild.upsert({
    where: { id: GUILD_ID },
    update: goodbyeFields as any,
    create: { id: GUILD_ID, ...(goodbyeFields as any) },
  });
  const leaver = makeMember(nextId("u"), "Marco");
  leaver.user.username = "marco_dev";
  mockClient.emit(Events.GuildMemberRemove, leaver);
  await wait(400);
  const sentGoodbye = goodbyeChannel.sent;
  check("despedida enviada al canal", sentGoodbye.length === 1, `got ${sentGoodbye.length}`);
  const goodbyePayload = sentGoodbye[0]?.payload;
  const goodbyeEmbeds = goodbyePayload?.embeds ?? [];
  check("despedida con embed", goodbyeEmbeds.length === 1, `embeds ${goodbyeEmbeds.length}`);
  const embedData = goodbyeEmbeds[0]?.data ?? goodbyeEmbeds[0];
  const embedText = JSON.stringify(embedData);
  check(
    "embed con username y server",
    embedText.includes("marco_dev") && embedText.includes("Sim Guild"),
    embedText.slice(0, 200),
  );

  goodbyeChannel.sent.length = 0;
  const joinerLeaver = makeMember(nextId("u"), "Ciclo Corto");
  joinerLeaver.user.username = "ciclo_corto";
  mockClient.emit(Events.GuildMemberAdd, joinerLeaver);
  await wait(300);
  mockClient.emit(Events.GuildMemberRemove, joinerLeaver);
  await wait(300);
  check(
    "despedida tras join en la misma sesion",
    goodbyeChannel.sent.length === 1,
    `got ${goodbyeChannel.sent.length}`,
  );

  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { goodbyeEnabled: false },
  });
}

async function secBoost() {
  console.log("=== BOOST (TEXT) ===");
  const boostChannel = makeTextChannel(nextId("ch"), "boosts");
  const boostFields = {
    boostEnabled: true,
    boostChannelId: boostChannel.id,
    boostIgnoreBots: true,
    boostStyle: "TEXT",
    boostMessage: "{{userMention}} hizo boost a {{server}}! Ya son {{boost}} boosts.",
  } as any;
  await prisma.guild.upsert({
    where: { id: GUILD_ID },
    update: boostFields,
    create: { id: GUILD_ID, ...boostFields },
  });
  const boosterOld = makeMember(nextId("u"), "Patrocinador", {
    premiumSince: null,
  });
  const boosterNew = makeMember(boosterOld.id, "Patrocinador", {
    premiumSince: new Date(),
  });
  boosterNew.user.username = boosterOld.user.username;
  boosterNew.roles.cache = boosterOld.roles.cache;
  boosterNew.guild = guildRef;
  boosterOld.guild = guildRef;
  mockClient.emit(Events.GuildMemberUpdate, boosterOld, boosterNew);
  await wait(400);
  const sentBoost = boostChannel.sent;
  check("boost enviado al canal", sentBoost.length === 1, `got ${sentBoost.length}`);
  const boostContent = String(sentBoost[0]?.payload?.content ?? "");
  check(
    "boost con mention y conteo",
    boostContent.includes("<@") && boostContent.includes("Sim Guild") && boostContent.includes("3"),
    boostContent,
  );
  const sameOld = makeMember(nextId("u"), "YaBooster", {
    premiumSince: new Date(),
  });
  const sameNew = makeMember(sameOld.id, "YaBooster", {
    premiumSince: new Date(),
  });
  sameNew.user.username = sameOld.user.username;
  sameNew.guild = guildRef;
  sameOld.guild = guildRef;
  boostChannel.sent.length = 0;
  mockClient.emit(Events.GuildMemberUpdate, sameOld, sameNew);
  await wait(300);
  check(
    "sin reenvio si ya era booster",
    boostChannel.sent.length === 0,
    `got ${boostChannel.sent.length}`,
  );
  await prisma.guild.upsert({
    where: { id: GUILD_ID },
    update: { boostEnabled: false },
    create: { id: GUILD_ID },
  });
}

async function secPreview() {
  console.log("=== PREVIEW (sendPreview por la API) ===");
  const previewChannel = makeTextChannel(nextId("ch"), "pruebas");
  const previewFields = {
    welcomeEnabled: true,
    welcomeChannelId: previewChannel.id,
    welcomeStyle: "TEXT",
    welcomeServerMessage: "Preview de {{username}} en {{server}}.",
  } as any;
  await prisma.guild.upsert({
    where: { id: GUILD_ID },
    update: previewFields,
    create: { id: GUILD_ID, ...previewFields },
  });
  previewChannel.sent.length = 0;
  const result = await sendPreview(
    GUILD_ID,
    "welcome",
    previewChannel.id,
    OPENER_ID,
  );
  check("preview ok", result.ok === true, JSON.stringify(result));
  const previewSent = previewChannel.sent;
  check("preview enviado al canal", previewSent.length === 1, `got ${previewSent.length}`);
  const previewContent = String(previewSent[0]?.payload?.content ?? "");
  check(
    "preview con prefijo [PRUEBA] y username",
    previewContent.includes("[PRUEBA]") && previewContent.includes("Shadow"),
    previewContent,
  );
  const fallback = await sendPreview(GUILD_ID, "boost", previewChannel.id);
  check(
    "preview de boost desactivado devuelve error",
    fallback.ok === false && Boolean(fallback.error),
    JSON.stringify(fallback),
  );
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { welcomeEnabled: false },
  });
}

async function secComunidadViva() {
  console.log("=== COMUNIDAD VIVA: FEED PUBLICO ===");
  const feedChannel = makeTextChannel(nextId("ch"), "anuncios-comunidad");
  const feedUser = "u-feed-001";
  makeMember(feedUser, "Usuario Feed");

  await prisma.guild.upsert({
    where: { id: GUILD_ID },
    update: {
      activityAnnounceChannelId: feedChannel.id,
      xpAnnounceChannelId: feedChannel.id,
    },
    create: {
      id: GUILD_ID,
      activityAnnounceChannelId: feedChannel.id,
      xpAnnounceChannelId: feedChannel.id,
    },
  });
  communityFeedService.invalidate();

  const embedsOf = (channel: any) =>
    String(
      JSON.stringify(channel.sent.map((item: any) => item.payload.embeds ?? [])),
    );

  const levelOk = await communityFeedService.levelUp(GUILD_ID, feedUser, 5, {
    xp: 20,
    xpNeeded: 500,
    position: 3,
    total: 40,
  });
  check("publica subida de nivel", levelOk === true);
  check("el aviso llega al canal", embedsOf(feedChannel).includes("Subida de nivel"));
  check(
    "los avisos del feed no etiquetan a nadie",
    feedChannel.sent.every(
      (item: any) =>
        !JSON.stringify(item.payload?.content ?? "").includes("<@") ||
        item.payload?.allowedMentions?.parse?.length === 0 ||
        (item.payload?.allowedMentions?.users ?? []).length === 0,
    ),
    JSON.stringify(feedChannel.sent.map((item: any) => item.payload?.content)),
  );

  const duplicated = await communityFeedService.levelUp(GUILD_ID, feedUser, 5);
  check("no repite el mismo aviso", duplicated === false);

  const achievementOk = await communityFeedService.achievement(GUILD_ID, feedUser, {
    name: "Primer mensaje",
    description: "Escribiste por primera vez.",
    rewardCoins: 100,
  });
  check("publica logro", achievementOk === true);

  const perfectOk = await communityFeedService.perfectDay(GUILD_ID, feedUser, {
    quests: 5,
    coins: 1150,
    gems: 15,
  });
  check("publica dia perfecto", perfectOk === true);
  check("el dia perfecto lista recompensas", embedsOf(feedChannel).includes("perfecto"));

  const streakOk = await communityFeedService.streak(GUILD_ID, feedUser, {
    days: 7,
    milestone: 7,
  });
  check("publica hito de racha", streakOk === true);

  const jackpotOk = await communityFeedService.jackpot(GUILD_ID, feedUser, {
    game: "BLACKJACK",
    net: 1200,
    bet: 300,
  });
  check("publica jugada grande", jackpotOk === true);
  check("la jugada grande usa el nombre del juego", embedsOf(feedChannel).includes("Blackjack"));

  feedChannel.sent.length = 0;
  (communityFeedService as any).buckets.clear();
  (communityFeedService as any).dedupe.clear();
  await economyService.grant(GUILD_ID, OPENER_ID, 5000, "COINS", "ADMIN_GRANT", {
    reason: "sim jackpot",
  });
  const bigBet = COMMUNITY_FEED_JACKPOT_MIN_NET + 200;
  const realRandom = Math.random;
  Math.random = () => 0.1;
  try {
    await startMinigame("COINFLIP", bigBet);
  } finally {
    Math.random = realRandom;
  }
  await wait(200);
  check(
    "una apuesta grande ganada sale al feed",
    embedsOf(feedChannel).includes("Jugada grande en Cara o cruz"),
    embedsOf(feedChannel).slice(0, 300),
  );

  feedChannel.sent.length = 0;
  await startMinigame("COINFLIP", 50);
  await wait(200);
  check(
    "una apuesta chica no ensucia el feed",
    !embedsOf(feedChannel).includes("Jugada grande"),
    embedsOf(feedChannel).slice(0, 300),
  );

  feedChannel.sent.length = 0;
  await prisma.guild.update({
    where: { id: GUILD_ID },
    data: { activityWeeklyEnabled: true },
  });
  await prisma.memberStats.upsert({
    where: { guildId_userId: { guildId: GUILD_ID, userId: feedUser } },
    create: { guildId: GUILD_ID, userId: feedUser, totalMessages: 500, currentStreak: 12, longestStreak: 12 },
    update: { totalMessages: 500, currentStreak: 12, longestStreak: 12 },
  });
  await activityService.runWeeklyJob(GUILD_ID);
  const weeklyFeed = embedsOf(feedChannel);
  check(
    "ranking semanal publicado",
    weeklyFeed.includes("Ranking de actividad"),
    weeklyFeed.slice(0, 300),
  );
  check(
    "premio semanal pagado al top de rachas",
    weeklyFeed.includes("Premios semanales de actividad"),
    weeklyFeed.slice(0, 300),
  );
  const prizeTx = await prisma.economyTransaction.findFirst({
    where: { guildId: GUILD_ID, userId: feedUser, type: "EVENT_REWARD", amount: 2000 },
  });
  check("ledger del premio semanal", Boolean(prizeTx), JSON.stringify(prizeTx));

  await prisma.guild.create({ data: { id: "g-sim-sin-canal" } });
  communityFeedService.invalidate();
  const silent = await communityFeedService.publish("g-sim-sin-canal", {
    embeds: [new EmbedBuilder().setTitle("sin canal")],
  });
  check("sin canal configurado no publica nada", silent === false);

  await prisma.memberStats.upsert({
    where: { guildId_userId: { guildId: GUILD_ID, userId: feedUser } },
    update: { totalMessages: 50 },
    create: { guildId: GUILD_ID, userId: feedUser, totalMessages: 50 },
  });
  const sentBefore = feedChannel.sent.length;
  const fresh = await achievementService.checkUnlocks(GUILD_ID, feedUser);
  check(
    "el logro real se anuncia solo",
    fresh.length >= 1 && feedChannel.sent.length > sentBefore,
    `fresh ${fresh.length} sent ${feedChannel.sent.length} -> ${sentBefore}`,
  );

  const stats = await prisma.memberStats.findUnique({
    where: { guildId_userId: { guildId: GUILD_ID, userId: feedUser } },
  });
  check(
    "el logro pago la recompensa",
    Boolean(stats) && (await prisma.economyTransaction.count({
      where: { guildId: GUILD_ID, userId: feedUser, type: "ACHIEVEMENT_REWARD" },
    })) >= 1,
  );
}

async function secReputacion() {
  console.log("=== REPUTACION: REGISTROS, VOUCHES, RED Y AVISOS ===");
  const alertChannel = makeTextChannel(nextId("ch"), "avisos-reputacion");
  const logChannel = makeTextChannel(nextId("ch"), "logs-reputacion");
  const repUser = "u-rep-001";
  const repOther = "u-rep-002";
  const repTemp = "u-rep-003";
  const otherGuildId = "g-sim-002";
  makeMember(repUser, "Usuario Reportado");
  makeMember(repOther, "Usuario Ejemplo");
  makeMember(repTemp, "Usuario Temporal");

  const settings = await reputationService.updateSettings(
    GUILD_ID,
    {
      enabled: true,
      networkEnabled: true,
      alertOnTicket: true,
      logChannelId: logChannel.id,
      roleIds: [STAFF_ROLE_ID],
      reviewRoleIds: [ADMIN_ROLE_ID],
    },
    ADMIN_ID,
  );
  check("settings enabled", settings.enabled === true);
  check("settings red activada", settings.networkEnabled === true);
  check(
    "settings roles de registro",
    settings.roleIds.includes(STAFF_ROLE_ID),
    JSON.stringify(settings.roleIds),
  );
  check(
    "settings roles de revision",
    settings.reviewRoleIds.includes(ADMIN_ROLE_ID),
    JSON.stringify(settings.reviewRoleIds),
  );
  const guildRow = await prisma.guild.findUnique({ where: { id: GUILD_ID } });
  check("guild guarda el flag", guildRow?.reputationEnabled === true);

  const entry1 = await reputationService.createEntry(
    {
      guildId: GUILD_ID,
      userId: repUser,
      actorId: ADMIN_ID,
      kind: "BLACKLIST",
      severity: "MEDIUM",
      reason: "No pago la comision acordada",
      publicSummary: "No cumplio con el pago acordado",
      internalNote: "Confirmado con capturas del chat",
      tags: ["No-Pago", "no-pago"],
      evidence: [
        {
          kind: "LINK",
          label: "Captura",
          url: "https://example.com/captura.png",
        },
      ],
    },
    guildRef,
  );
  check(
    "registro activo creado",
    entry1.status === "ACTIVE" && entry1.kind === "BLACKLIST",
    `${entry1.status} ${entry1.kind}`,
  );
  check(
    "etiquetas normalizadas",
    entry1.tags.length === 1 && entry1.tags[0] === "no-pago",
    JSON.stringify(entry1.tags),
  );
  check(
    "evidencia enlazada",
    entry1.evidence.length === 1 &&
      entry1.evidence[0]!.url === "https://example.com/captura.png",
  );

  const entry1b = await reputationService.createEntry(
    {
      guildId: GUILD_ID,
      userId: repUser,
      actorId: ADMIN_ID,
      kind: "BLACKLIST",
      severity: "CRITICAL",
      reason: "No pago la comision acordada (reincidente)",
    },
    guildRef,
  );
  const blacklistCount = await prisma.reputationEntry.count({
    where: { guildId: GUILD_ID, userId: repUser, kind: "BLACKLIST" },
  });
  check("upsert no duplica el registro", blacklistCount === 1, `got ${blacklistCount}`);
  check(
    "upsert actualiza severidad",
    entry1b.id === entry1.id && entry1b.severity === "CRITICAL",
    `${entry1b.id} ${entry1b.severity}`,
  );

  const watchEntry = await reputationService.createEntry(
    {
      guildId: GUILD_ID,
      userId: repUser,
      actorId: ADMIN_ID,
      kind: "WATCHLIST",
      severity: "LOW",
      reason: "Sospecha de multicuenta",
    },
    guildRef,
  );
  await reputationService.createEntry(
    {
      guildId: GUILD_ID,
      userId: repOther,
      actorId: ADMIN_ID,
      kind: "SCAM",
      severity: "CRITICAL",
      reason: "Estafa verificada por el staff",
      tags: ["estafa"],
    },
    guildRef,
  );

  const audits = await prisma.auditLog.count({
    where: { guildId: GUILD_ID, action: "REPUTATION_ENTRY_SAVED" },
  });
  check("auditoria de registros", audits >= 4, `got ${audits}`);

  const profileBefore = await reputationService.profileForGuild(
    GUILD_ID,
    repUser,
    guildRef,
  );
  check("perfil en modo red", profileBefore.scope === "network", profileBefore.scope);
  check(
    "perfil cuenta blacklist",
    profileBefore.counts.blacklist === 1,
    `got ${profileBefore.counts.blacklist}`,
  );
  check(
    "perfil cuenta vigilancia",
    profileBefore.counts.watchlist === 1,
    `got ${profileBefore.counts.watchlist}`,
  );
  check("score castigado", profileBefore.score < 50, `score ${profileBefore.score}`);
  check(
    "perfil expone resumen publico",
    profileBefore.entries.some(
      (entry) => entry.publicSummary === "No cumplio con el pago acordado",
    ),
  );
  const scamProfile = await reputationService.profileForGuild(
    GUILD_ID,
    repOther,
    guildRef,
  );
  check(
    "estafa deja el perfil al minimo",
    scamProfile.score === 0 && scamProfile.counts.scam === 1,
    `${scamProfile.score} scam ${scamProfile.counts.scam}`,
  );

  const expiring = await reputationService.createEntry(
    {
      guildId: GUILD_ID,
      userId: repTemp,
      actorId: ADMIN_ID,
      kind: "BLACKLIST",
      severity: "LOW",
      reason: "Suspension temporal",
      expiresAt: new Date(Date.now() - 3_600_000),
    },
    guildRef,
  );
  const expiredCount = await reputationService.expireDue();
  const expiredRow = await prisma.reputationEntry.findUnique({
    where: { id: expiring.id },
  });
  check(
    "sweep expira registros vencidos",
    expiredCount >= 1 && expiredRow?.status === "REVOKED",
    `count ${expiredCount} status ${expiredRow?.status}`,
  );

  const selfVouch = await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: repUser,
      toUserId: repUser,
      actorId: repUser,
      rating: 5,
    },
    guildRef,
  );
  check("vouch propio rechazado", selfVouch.ok === false, selfVouch.message);

  const vouch = await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: ADMIN_ID,
      toUserId: repUser,
      actorId: ADMIN_ID,
      rating: 5,
      comment: "Entrego a tiempo y sin problemas",
    },
    guildRef,
  );
  check("vouch creado", vouch.ok === true && vouch.vouch?.rating === 5);
  check(
    "vouch sin ticket queda sin verificar",
    vouch.vouch?.verified === false,
    JSON.stringify(vouch.vouch?.verified),
  );
  const profileAfter = await reputationService.profileForGuild(
    GUILD_ID,
    repUser,
    guildRef,
  );
  check(
    "vouch suma al promedio",
    profileAfter.vouchSummary.total === 1 && profileAfter.vouchSummary.average === 5,
    JSON.stringify(profileAfter.vouchSummary),
  );
  check(
    "sin prueba el score no se mueve",
    profileAfter.score === profileBefore.score &&
      profileAfter.unverifiedVouches === 1 &&
      profileAfter.verifiedVouches === 0,
    `${profileBefore.score} -> ${profileAfter.score} verificados ${profileAfter.verifiedVouches}`,
  );

  const fakeTicketVouch = await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: ADMIN_ID,
      toUserId: repUser,
      actorId: ADMIN_ID,
      rating: 5,
      ticketId: "ticket-que-no-existe",
    },
    guildRef,
  );
  check(
    "ticket inexistente no verifica el vouch",
    fakeTicketVouch.vouch?.verified === false,
    fakeTicketVouch.message,
  );

  const claimedTicket = await prisma.ticket.create({
    data: {
      guildId: GUILD_ID,
      number: 9901,
      channelId: nextId("ch"),
      openerId: OPENER_ID,
      claimedById: ADMIN_ID,
      status: "CLAIMED",
    },
  });
  const closedTicket = await prisma.ticket.create({
    data: {
      guildId: GUILD_ID,
      number: 9902,
      channelId: nextId("ch"),
      openerId: OPENER_ID,
      claimedById: ADMIN_ID,
      status: "CLOSED",
    },
  });
  const withOpenTicket = await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: OPENER_ID,
      toUserId: ADMIN_ID,
      actorId: OPENER_ID,
      rating: 5,
      ticketId: claimedTicket.id,
    },
    guildRef,
  );
  check(
    "un ticket sin cerrar no verifica",
    withOpenTicket.vouch?.verified === false,
    withOpenTicket.message,
  );
  const adminBefore = await reputationService.profileForGuild(
    GUILD_ID,
    ADMIN_ID,
    guildRef,
  );
  const withClosedTicket = await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: OPENER_ID,
      toUserId: ADMIN_ID,
      actorId: OPENER_ID,
      rating: 5,
      comment: "Cerro el ticket del pedido",
      ticketId: closedTicket.id,
    },
    guildRef,
  );
  check(
    "el ticket cerrado verifica el vouch",
    withClosedTicket.vouch?.verified === true,
    withClosedTicket.message,
  );
  const outsiderVouch = await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: repOther,
      toUserId: repTemp,
      actorId: repOther,
      rating: 5,
      ticketId: closedTicket.id,
    },
    guildRef,
  );
  check(
    "un tercero no se cuelga del ticket ajeno",
    outsiderVouch.vouch?.verified === false,
    outsiderVouch.message,
  );
  const adminAfter = await reputationService.profileForGuild(
    GUILD_ID,
    ADMIN_ID,
    guildRef,
  );
  check(
    "el vouch verificado si mueve el score",
    adminAfter.score > adminBefore.score &&
      adminAfter.verifiedVouches === 1 &&
      adminAfter.unverifiedVouches === 0,
    `${adminBefore.score} -> ${adminAfter.score} verificados ${adminAfter.verifiedVouches}`,
  );

  const revokedVouch = await reputationService.revokeVouch(
    GUILD_ID,
    vouch.vouch!.id,
    ADMIN_ID,
  );
  const profileRevoked = await reputationService.profileForGuild(
    GUILD_ID,
    repUser,
    guildRef,
  );
  check(
    "revocar vouch lo saca del promedio",
    revokedVouch === true && profileRevoked.vouchSummary.total === 0,
    `total ${profileRevoked.vouchSummary.total}`,
  );

  const evidenceOk = await reputationService.addEvidence(
    GUILD_ID,
    watchEntry.id,
    { kind: "TEXT", content: "Transcripcion del ticket de soporte" },
    ADMIN_ID,
  );
  const evidenceRow = await prisma.reputationEvidence.findFirst({
    where: { entryId: watchEntry.id, kind: "TEXT" },
  });
  check("agregar evidencia", evidenceOk === true && Boolean(evidenceRow));
  const evidenceDeleted = await reputationService.deleteEvidence(
    GUILD_ID,
    evidenceRow!.id,
    ADMIN_ID,
  );
  check("eliminar evidencia", evidenceDeleted === true);

  await reputationService.createVouch(
    {
      guildId: GUILD_ID,
      fromUserId: ADMIN_ID,
      toUserId: repUser,
      actorId: ADMIN_ID,
      rating: 4,
    },
    guildRef,
  );
  const board = await reputationService.leaderboard(GUILD_ID, 10, true);
  check(
    "el ranking solo cuenta vouches verificados",
    board.items.length === 1 &&
      board.items[0]!.userId === ADMIN_ID &&
      board.items[0]!.vouchCount === 1 &&
      board.items[0]!.rank === 1,
    JSON.stringify(board.items),
  );

  await prisma.guild.upsert({
    where: { id: otherGuildId },
    update: { reputationEnabled: true, reputationNetworkEnabled: true },
    create: {
      id: otherGuildId,
      reputationEnabled: true,
      reputationNetworkEnabled: true,
    },
  });
  await reputationService.createEntry(
    {
      guildId: otherGuildId,
      userId: repUser,
      actorId: ADMIN_ID,
      kind: "BLACKLIST",
      severity: "HIGH",
      reason: "Deuda pendiente en otra comunidad",
      publicSummary: "Deuda pendiente en otra comunidad",
    },
    null,
  );
  const profileNetwork = await reputationService.profileForGuild(
    GUILD_ID,
    repUser,
    guildRef,
  );
  check(
    "la red suma registros de otras comunidades",
    profileNetwork.counts.blacklist === 2,
    `got ${profileNetwork.counts.blacklist}`,
  );
  check(
    "perfil lista comunidades",
    profileNetwork.communities.length >= 2,
    JSON.stringify(profileNetwork.communities),
  );

  const publicProfile = await reputationService.publicProfile(repUser);
  check(
    "perfil publico usa el resumen publico",
    publicProfile.entries.some(
      (entry) => entry.summary === "No cumplio con el pago acordado",
    ),
  );
  check(
    "perfil publico no filtra notas internas",
    publicProfile.entries.every((entry) => !("internalNote" in entry)),
  );
  check(
    "perfil publico solo expone activos de la red",
    publicProfile.entries.length === 3 && publicProfile.counts.watchlist === 1,
    `entries ${publicProfile.entries.length} watch ${publicProfile.counts.watchlist}`,
  );
  check(
    "perfil publico cuenta estafas de la red",
    publicProfile.counts.blacklist === 2,
    `got ${publicProfile.counts.blacklist}`,
  );

  const publicLog = await reputationService.publicLog({});
  check(
    "registro publico lista entradas activas",
    publicLog.items.length >= 3 && publicLog.items.every((entry) => entry.userId),
    `items ${publicLog.items.length}`,
  );
  check(
    "registro publico filtra por tipo",
    (
      await reputationService.publicLog({ kind: "SCAM" })
    ).items.every((entry) => entry.kind === "SCAM"),
  );
  const logSearchId = "999999999999999999";
  await reputationService.createEntry(
    {
      guildId: GUILD_ID,
      userId: logSearchId,
      actorId: null,
      kind: "WATCHLIST",
      reason: "Busqueda directa por ID",
    },
    null,
  );
  check(
    "registro publico busca por id",
    (await reputationService.publicLog({ query: logSearchId })).items.length === 1,
  );
  check(
    "registro publico busca por texto",
    (await reputationService.publicLog({ query: "pago" })).items.length >= 1,
  );
  check(
    "registro publico filtra por comunidad",
    (
      await reputationService.publicLog({ guildId: GUILD_ID })
    ).items.every((entry) => entry.guildId === GUILD_ID),
  );
  check(
    "registro publico incluye comunidades",
    publicLog.communities.length >= 2,
    `communities ${publicLog.communities.length}`,
  );

  await reputationService.alertOnTicketOpen(guildRef, alertChannel, repUser);
  check(
    "aviso automatico al abrir ticket",
    String(
      JSON.stringify(alertChannel.sent.map((item: any) => item.payload.embeds ?? [])),
    ).includes("Aviso de reputacion"),
    `sent ${alertChannel.sent.length}`,
  );
  await reputationService.notifyEntry(guildRef, repUser, "Admin", "BLACKLIST");
  check(
    "aviso al canal de registros",
    logChannel.sent.length >= 1 &&
      String(
        JSON.stringify(logChannel.sent.map((item: any) => item.payload.embeds ?? [])),
      ).includes("Blacklist registrada"),
    `sent ${logChannel.sent.length}`,
  );

  const found = await reputationService.searchMembers(guildRef, "Reportado");
  check(
    "busqueda por nombre",
    found.some((member) => member.id === repUser),
    JSON.stringify(found),
  );

  const revokedEntry = await reputationService.revokeEntry(
    GUILD_ID,
    entry1.id,
    ADMIN_ID,
  );
  const revokedRow = await prisma.reputationEntry.findUnique({
    where: { id: entry1.id },
  });
  check(
    "revocar registro",
    revokedEntry === true && revokedRow?.status === "REVOKED",
    revokedRow?.status,
  );
  const deletedEntry = await reputationService.deleteEntry(
    GUILD_ID,
    entry1.id,
    ADMIN_ID,
  );
  const deletedRow = await prisma.reputationEntry.findUnique({
    where: { id: entry1.id },
  });
  check(
    "eliminar registro",
    deletedEntry === true && deletedRow === null,
    JSON.stringify(deletedRow),
  );
  check(
    "revocados y eliminados quedan auditados",
    (await prisma.auditLog.count({
      where: { guildId: GUILD_ID, action: "REPUTATION_ENTRY_REVOKED" },
    })) >= 1 &&
      (await prisma.auditLog.count({
        where: { guildId: GUILD_ID, action: "REPUTATION_ENTRY_DELETED" },
      })) >= 1,
  );
}

async function main() {
  const startedAt = Date.now();
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const simDb = join(scriptDir, "../../../packages/db/prisma/sim-flow.db");
  if (!existsSync(simDb)) {
    const pnpm = process.env.npm_execpath;
    if (!pnpm) {
      throw new Error("Falta la sim DB. Corri pnpm db:push antes de pnpm sim");
    }
    console.log("Creando la sim DB con db push...");
    const pushed = spawnSync(
      process.execPath,
      [pnpm, "--filter", "@central-dev/db", "db:push"],
      {
        cwd: join(scriptDir, "../.."),
        env: { ...process.env, DATABASE_URL: "file:./sim-flow.db" },
        stdio: "inherit",
      },
    );
    if (pushed.status !== 0) {
      throw new Error("db push fallo al crear la sim DB");
    }
  }
  await resetDb();

  if (section("setup")) await secSetup();
  if (section("setup-idempotente")) await secSetupIdempotente();
  if (section("tickets")) await secTickets();
  if (section("numeracion")) await secNumeracion();
  if (section("transcripcion")) await secTranscripcion();
  if (section("claim")) await secClaim();
  if (section("close")) await secClose();
  if (section("reopen")) await secReopen();
  if (section("reset")) await secReset();
  if (section("autoroles")) await secAutoroles();
  if (section("autorol-entrada")) await secAutorolEntrada();
  if (section("postulaciones")) await secPostulaciones();
  if (section("claim-unclaim")) await secClaimUnclaim();
  if (section("reviews")) await secReviews();
  if (section("audit")) await secAudit();
  if (section("economia-seed")) await secEconomiaSeed();
  if (section("economia-ledger")) await secEconomiaLedger();
  if (section("economia-shop")) await secEconomiaShop();
  if (section("minijuegos")) await secMinijuegos();
  if (section("negocios")) await secNegocios();
  if (section("leaderboard")) await secLeaderboard();
  if (section("retencion")) await secRetencion();
  if (section("backups")) await secBackups();
  if (section("sistemas")) await secSistemas();
  if (section("bienvenida")) await secBienvenida();
  if (section("despedida")) await secDespedida();
  if (section("boost")) await secBoost();
  if (section("preview")) await secPreview();
  if (section("reputacion")) await secReputacion();
  if (section("comunidadviva")) await secComunidadViva();

  const totalPass = Object.values(sections).reduce(
    (acc, current) => acc + current.pass,
    0,
  );
  const totalFail = Object.values(sections).reduce(
    (acc, current) => acc + current.fail,
    0,
  );
  const report = {
    filter,
    ok: totalFail === 0,
    pass: totalPass,
    fail: totalFail,
    sections,
    durationMs: Date.now() - startedAt,
  };
  console.log(`\nRESULTADO: ${totalPass} PASS, ${totalFail} FAIL`);
  console.log(`SIM_REPORT=${JSON.stringify(report)}`);
  process.exitCode = totalFail > 0 ? 1 : 0;
  await prisma.$disconnect();
  const safety = setTimeout(() => process.exit(process.exitCode ?? 0), 3000);
  safety.unref();
}

main().catch(async (err) => {
  console.error("SIM ERROR", err);
  try {
    await prisma.$disconnect();
  } catch {
    void 0;
  }
  process.exit(1);
});
