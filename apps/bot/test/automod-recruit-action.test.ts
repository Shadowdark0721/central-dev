import assert from "node:assert/strict";
import test from "node:test";
import { AutomodService } from "../src/modules/automod/AutomodService";

const GUILD = "1485419548571336737";
const CHAT = "1534738011445661796";
const COLLAB = "1534738086880088064";
const USER = "999888777666555444";

interface Sink {
  deleted: number;
  sent: Array<{ content?: string; allowedMentions?: unknown }>;
  noticeDeletes: number;
  warns: unknown[];
  audits: Array<{ data?: { action?: string; details?: Record<string, unknown> } }>;
}

function emptySink(): Sink {
  return { deleted: 0, sent: [], noticeDeletes: 0, warns: [], audits: [] };
}

function ruleRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "recruitcd0000000000000001",
    guildId: GUILD,
    kind: "RECRUIT",
    pattern: null,
    action: "DELETE",
    threshold: 0,
    durationMinutes: 0,
    redirectChannelId: COLLAB,
    exemptChannelIds: COLLAB,
    responseMessage: "Para buscar equipo usa {channel}.",
    enabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
}

function fakeDb(rows: unknown[], sink: Sink) {
  return {
    guild: { findUnique: async () => ({ automodEnabled: true }) },
    automodRule: { findMany: async () => rows },
    warn: {
      create: async (args: unknown) => {
        sink.warns.push(args);
        return {};
      }
    },
    auditLog: {
      create: async (args: { data?: { action?: string; details?: Record<string, unknown> } }) => {
        sink.audits.push(args);
        return {};
      }
    }
  };
}

function fakeMessage(channelId: string, sink: Sink, content = "busco devs") {
  const notice = {
    id: "notice-1",
    delete: async () => {
      sink.noticeDeletes += 1;
    }
  };
  return {
    id: "msg-1",
    guildId: GUILD,
    channelId,
    content,
    author: { bot: false },
    member: {
      id: USER,
      communicationDisabledUntil: null,
      permissions: { has: () => false, bitfield: 0n },
      roles: { cache: { size: 0, has: () => false, get: () => undefined, values: () => [].values(), some: () => false } },
      guild: { name: "Central Dev" },
      send: async () => undefined,
      timeout: async () => undefined
    },
    channel: {
      id: channelId,
      send: async (payload: { content?: string }) => {
        sink.sent.push(payload);
        return notice;
      }
    },
    delete: async () => {
      sink.deleted += 1;
    }
  };
}

test("applyRecruit borra, avisa con el canal destino, no crea Warn y audita", async () => {
  const sink = emptySink();
  const service = new AutomodService(fakeDb([ruleRow()], sink) as never);

  await service.onMessage(fakeMessage(CHAT, sink) as never);

  assert.equal(sink.deleted, 1, "deberia borrar el mensaje");
  assert.equal(sink.sent.length, 1, "deberia publicar un aviso");
  const notice = sink.sent[0];
  assert.match(notice.content ?? "", new RegExp(`<@${USER}>`));
  assert.match(notice.content ?? "", new RegExp(`<#${COLLAB}>`));
  assert.match(notice.content ?? "", /Para buscar equipo usa/);
  assert.deepEqual(notice.allowedMentions, { users: [USER] });
  assert.equal(sink.warns.length, 0, "no deberia crear Warn");
  assert.equal(sink.audits.length, 1);
  assert.equal(sink.audits[0].data?.action, "AUTOMOD_ACTION");
  assert.equal((sink.audits[0].data?.details as Record<string, unknown>)?.ruleKind, "RECRUIT");
});

test("un canal exento no borra ni avisa", async () => {
  const sink = emptySink();
  const service = new AutomodService(fakeDb([ruleRow()], sink) as never);

  await service.onMessage(fakeMessage(COLLAB, sink) as never);

  assert.equal(sink.deleted, 0);
  assert.equal(sink.sent.length, 0);
  assert.equal(sink.warns.length, 0);
  assert.equal(sink.audits.length, 0);
});

test("un mensaje que no es de reclutamiento no se toca", async () => {
  const sink = emptySink();
  const service = new AutomodService(fakeDb([ruleRow()], sink) as never);

  await service.onMessage(fakeMessage(CHAT, sink, "hola, todo bien") as never);

  assert.equal(sink.deleted, 0);
  assert.equal(sink.sent.length, 0);
  assert.equal(sink.warns.length, 0);
});

test("el aviso se autoborra al vencer el TTL", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sink = emptySink();
  const service = new AutomodService(fakeDb([ruleRow()], sink) as never);

  await service.onMessage(fakeMessage(CHAT, sink) as never);
  assert.equal(sink.noticeDeletes, 0);

  t.mock.timers.tick(10_000);
  assert.equal(sink.noticeDeletes, 1, "el aviso deberia borrarse solo");
});
