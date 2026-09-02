import { config } from "dotenv";
import { resolve } from "node:path";
import { prisma, Prisma } from "@central-dev/db";
import { DEFAULT_MODERATOR_APPLICATION_QUESTIONS } from "@central-dev/shared";

config({ path: resolve(process.cwd(), "../../.env"), override: true });

const guildId =
  process.env.TEST_DISCORD_GUILD_ID || process.env.DISCORD_GUILD_ID;
if (!guildId) {
  console.error("Falta TEST_DISCORD_GUILD_ID o DISCORD_GUILD_ID");
  process.exit(1);
}

await prisma.guild.upsert({
  where: { id: guildId },
  update: {
    applicationQuestions:
      DEFAULT_MODERATOR_APPLICATION_QUESTIONS as unknown as Prisma.InputJsonValue,
  },
  create: {
    id: guildId,
    applicationQuestions:
      DEFAULT_MODERATOR_APPLICATION_QUESTIONS as unknown as Prisma.InputJsonValue,
  },
});

const reason = await prisma.ticketReason.findFirst({
  where: {
    guildId,
    OR: [
      { isApplication: true },
      { label: { contains: "Postulacion" } },
      { label: { contains: "postulacion" } },
      { label: { contains: "staff" } },
      { label: { contains: "Moderador" } },
      { label: { contains: "moderador" } },
    ],
  },
});

if (reason) {
  await prisma.ticketReason.update({
    where: { id: reason.id },
    data: {
      isApplication: true,
      label: reason.isApplication ? reason.label : "Postulacion a staff",
      description:
        reason.description ||
        "Solicita el rol de Staff de Soporte completando el formulario.",
    },
  });
  console.log("TEST_FORM_OK", {
    guildId,
    questions: DEFAULT_MODERATOR_APPLICATION_QUESTIONS.length,
    reasonId: reason.id,
  });
} else {
  const created = await prisma.ticketReason.create({
    data: {
      guildId,
      label: "Postulacion a staff",
      description:
        "Solicita el rol de Staff de Soporte completando el formulario.",
      emoji: "🛡️",
      isApplication: true,
      enabled: true,
      sortOrder: 99,
    },
  });
  console.log("TEST_FORM_OK", {
    guildId,
    questions: DEFAULT_MODERATOR_APPLICATION_QUESTIONS.length,
    reasonId: created.id,
    createdReason: true,
  });
}

await prisma.$disconnect();
