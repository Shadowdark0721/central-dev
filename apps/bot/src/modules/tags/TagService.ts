import { prisma } from "@central-dev/db";
import type { GuildTag } from "@central-dev/db";
import { isGuildAdmin } from "../../util/admin.js";
import type { GuildMember } from "discord.js";

export class TagService {
  async get(
    guildId: string,
    name: string,
  ): Promise<{ ok: boolean; content?: string; error?: string }> {
    const normalized = name.trim().toLowerCase();
    const tag = await prisma.guildTag.findFirst({
      where: { guildId, name: normalized },
    });
    if (!tag) {
      return { ok: false, error: "Ese tag no existe." };
    }
    await prisma.guildTag
      .update({
        where: { id: tag.id },
        data: { usageCount: { increment: 1 } },
      })
      .catch(() => undefined);
    return { ok: true, content: tag.content };
  }

  async create(
    guildId: string,
    actor: GuildMember,
    name: string,
    content: string,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!(await isGuildAdmin(actor))) {
      return { ok: false, error: "Solo admins pueden crear tags." };
    }
    const normalized = name.trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,32}$/.test(normalized)) {
      return {
        ok: false,
        error: "El nombre solo puede tener letras, numeros, guiones (max 32).",
      };
    }
    if (content.trim().length === 0 || content.length > 2000) {
      return { ok: false, error: "El contenido debe tener entre 1 y 2000 caracteres." };
    }
    const existing = await prisma.guildTag.findUnique({
      where: { guildId_name: { guildId, name: normalized } },
    });
    if (existing) {
      return { ok: false, error: "Ese tag ya existe." };
    }
    await prisma.guildTag.create({
      data: {
        guildId,
        name: normalized,
        content,
        createdById: actor.id,
      },
    });
    return { ok: true };
  }

  async update(
    guildId: string,
    actor: GuildMember,
    name: string,
    content: string,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!(await isGuildAdmin(actor))) {
      return { ok: false, error: "Solo admins pueden editar tags." };
    }
    const normalized = name.trim().toLowerCase();
    const updated = await prisma.guildTag.updateMany({
      where: { guildId, name: normalized },
      data: { content },
    });
    if (updated.count === 0) {
      return { ok: false, error: "Ese tag no existe." };
    }
    return { ok: true };
  }

  async remove(
    guildId: string,
    actor: GuildMember,
    name: string,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!(await isGuildAdmin(actor))) {
      return { ok: false, error: "Solo admins pueden borrar tags." };
    }
    const normalized = name.trim().toLowerCase();
    const deleted = await prisma.guildTag.deleteMany({
      where: { guildId, name: normalized },
    });
    if (deleted.count === 0) {
      return { ok: false, error: "Ese tag no existe." };
    }
    return { ok: true };
  }

  async list(guildId: string): Promise<GuildTag[]> {
    return prisma.guildTag.findMany({
      where: { guildId },
      orderBy: [{ usageCount: "desc" }, { name: "asc" }],
    });
  }
}
