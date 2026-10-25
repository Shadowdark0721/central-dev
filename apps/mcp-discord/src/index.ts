import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createRuntime, shutdownRuntime, type Runtime } from "./discord.js";
import { isProfile, readProfile } from "./env.js";
import { createServer } from "./server.js";

function argValue(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return undefined;
  }
  return process.argv[index + 1];
}

function log(message: string): void {
  process.stderr.write(`central-discord mcp: ${message}\n`);
}

async function main(): Promise<void> {
  const profileArg = argValue("--profile") ?? "prod";
  if (!isProfile(profileArg)) {
    throw new Error(`Perfil invalido "${profileArg}". Usa --profile test o --profile prod`);
  }

  const useGateway = process.argv.includes("--gateway");
  const guildOverride = argValue("--guild");
  const config = readProfile(profileArg, guildOverride);
  const runtime: Runtime = await createRuntime(config, useGateway);
  const server = createServer(runtime, profileArg);
  const transport = new StdioServerTransport();

  const stop = async (): Promise<void> => {
    await shutdownRuntime(runtime);
    process.exit(0);
  };

  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());

  await server.connect(transport);
  log(`perfil=${profileArg} guild=${runtime.guildId} modo=${useGateway ? "gateway" : "rest"}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  log(`error fatal: ${message}`);
  process.exit(1);
});
