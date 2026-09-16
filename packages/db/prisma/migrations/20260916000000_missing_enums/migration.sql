-- Los enums faltaban en produccion (las migraciones crearon las columnas como TEXT
-- y el cliente Prisma generado espera enums nativos -> error 42704 en el sweep de encuestas).
DO $$ BEGIN CREATE TYPE "PollStatus" AS ENUM ('ACTIVE','CLOSED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AppealStatus" AS ENUM ('PENDING','APPROVED','REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AppealSanctionType" AS ENUM ('WARN','BAN','MUTE','KICK'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AutomodRuleKind" AS ENUM ('WORD','INVITE','FLOOD','CAPS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AutomodAction" AS ENUM ('DELETE','WARN','TIMEOUT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VoiceCounterType" AS ENUM ('MEMBERS','ONLINE','ROLE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "Poll" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Poll" ALTER COLUMN "status" TYPE "PollStatus" USING "status"::"PollStatus";
ALTER TABLE "Poll" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

ALTER TABLE "Appeal" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Appeal" ALTER COLUMN "status" TYPE "AppealStatus" USING "status"::"AppealStatus";
ALTER TABLE "Appeal" ALTER COLUMN "status" SET DEFAULT 'PENDING';
ALTER TABLE "Appeal" ALTER COLUMN "sanctionType" TYPE "AppealSanctionType" USING "sanctionType"::"AppealSanctionType";

ALTER TABLE "AutomodRule" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE "AutomodRule" ALTER COLUMN "kind" TYPE "AutomodRuleKind" USING "kind"::"AutomodRuleKind";
ALTER TABLE "AutomodRule" ALTER COLUMN "action" DROP DEFAULT;
ALTER TABLE "AutomodRule" ALTER COLUMN "action" TYPE "AutomodAction" USING "action"::"AutomodAction";
ALTER TABLE "AutomodRule" ALTER COLUMN "action" SET DEFAULT 'DELETE';

ALTER TABLE "VoiceCounter" ALTER COLUMN "counterType" DROP DEFAULT;
ALTER TABLE "VoiceCounter" ALTER COLUMN "counterType" TYPE "VoiceCounterType" USING "counterType"::"VoiceCounterType";
ALTER TABLE "VoiceCounter" ALTER COLUMN "counterType" SET DEFAULT 'MEMBERS';
