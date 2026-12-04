import "dotenv/config";
import {
  matchesRecruitPhrase,
  RECRUIT_DEFAULT_PHRASES,
} from "../src/modules/automod/AutomodService.js";

const API = "https://discord.com/api/v10";
const token = process.env.DISCORD_TOKEN;

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const argValue = (name: string, fallback: string) => {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : fallback;
};

const guildId = argValue("guild", "1485419548571336737");
const perChannel = Number(argValue("limit", "500"));
const phrases = argValue("frases", RECRUIT_DEFAULT_PHRASES);
const exemptArg = argValue("exempt", "");
const onlyIds = argValue("only", "")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);
const exemptName = /(busco.?equipo|buscar.?equipo|busco.?gente|busqueda.?de.?equipo|reclutamiento)/i;
const skipName = /(ticket|soporte|staff|log|transcrip|postulac|moderac|auditoria|denuncia)/i;
const VIEW_CHANNEL = 1n << 10n;

if (!token) {
  console.error("Falta DISCORD_TOKEN en .env");
  process.exit(1);
}

async function rest(path: string, method = "GET") {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        "Content-Type": "application/json",
      },
    });
    if (response.status === 429) {
      const body = (await response.json()) as { retry_after?: number };
      await new Promise((resolve) =>
        setTimeout(resolve, Math.ceil((body.retry_after ?? 1) * 1000)),
      );
      continue;
    }
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`${method} ${path} -> ${response.status} ${await response.text()}`);
    }
    return response.status === 204 ? null : response.json();
  }
  throw new Error(`${method} ${path} -> rate limited`);
}

interface ChannelRow {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
  permission_overwrites?: Array<{ id: string; type: number; deny: string; allow: string }>;
}

interface MessageRow {
  id: string;
  content: string;
  timestamp: string;
  author: { id: string; username: string; bot?: boolean };
}

if (args.includes("--guilds")) {
  const guilds = (await rest("/users/@me/guilds")) as Array<{ id: string; name: string }> | null;
  for (const guild of guilds ?? []) {
    console.log(`${guild.id} | ${guild.name}`);
  }
  process.exit(0);
}

const channels = (await rest(`/guilds/${guildId}/channels`)) as ChannelRow[] | null;
if (!channels) {
  console.error("No pude leer los canales del guild");
  process.exit(1);
}

if (args.includes("--list")) {
  for (const channel of channels) {
    if (channel.type === 0 || channel.type === 5) {
      console.log(`${channel.id} | ${channel.type} | ${channel.name}`);
    }
  }
  process.exit(0);
}

const textChannels = channels.filter(
  (channel) =>
    (channel.type === 0 || channel.type === 5) &&
    !skipName.test(channel.name) &&
    !(channel.permission_overwrites ?? []).some(
      (overwrite) =>
        overwrite.type === 0 && (BigInt(overwrite.deny) & VIEW_CHANNEL) === VIEW_CHANNEL,
    ),
);

const detectedExempt =
  exemptArg || textChannels.find((channel) => exemptName.test(channel.name))?.id || "";
if (!detectedExempt) {
  console.error("No encontre el canal de busco-equipo: pasalo con --exempt=<id>");
  process.exit(1);
}

console.log(`guild ${guildId}`);
console.log(`canal exento ${detectedExempt}`);
console.log(`canales a revisar ${textChannels.length}`);
console.log(`modo ${apply ? "APPLY" : "DRY-RUN"}`);

const matches: Array<{ channelId: string; channel: string; message: MessageRow }> = [];

for (const channel of textChannels) {
  if (channel.id === detectedExempt) {
    continue;
  }
  let before = "";
  let scanned = 0;
  while (scanned < perChannel) {
    const query = `?limit=100${before ? `&before=${before}` : ""}`;
    const page = (await rest(
      `/channels/${channel.id}/messages${query}`,
    )) as MessageRow[] | null;
    if (!page || page.length === 0) {
      break;
    }
    scanned += page.length;
    before = page[page.length - 1]!.id;
    for (const message of page) {
      if (message.author.bot) {
        continue;
      }
      if (message.content.includes(`<#${detectedExempt}>`)) {
        continue;
      }
      if (matchesRecruitPhrase(message.content, phrases)) {
        matches.push({ channelId: channel.id, channel: channel.name, message });
      }
    }
    if (page.length < 100) {
      break;
    }
  }
}

console.log(`coincidencias ${matches.length}`);
for (const match of matches) {
  const snippet = match.message.content.replace(/\s+/g, " ").slice(0, 110);
  console.log(
    `${match.channel} | ${match.message.timestamp} | ${match.message.author.username} | ${match.message.id} | ${snippet}`,
  );
}

if (!apply) {
  console.log("DRY-RUN sin borrar nada. Repetir con --apply para borrar.");
  process.exit(0);
}

const targets = onlyIds.length
  ? matches.filter((match) => onlyIds.includes(match.message.id))
  : matches;
console.log(`a borrar ${targets.length}`);

let deleted = 0;
let failed = 0;
for (const match of targets) {
  try {
    await rest(`/channels/${match.channelId}/messages/${match.message.id}`, "DELETE");
    deleted += 1;
  } catch (error) {
    failed += 1;
    console.log(`FALLO ${match.message.id} ${error instanceof Error ? error.message : error}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 350));
}

console.log(`borrados ${deleted}`);
console.log(`fallidos ${failed}`);
process.exit(failed > 0 ? 1 : 0);
