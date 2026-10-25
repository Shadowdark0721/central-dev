import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Runtime } from "./discord.js";
import { registerChannelTools } from "./tools/channels.js";
import { registerForumTools } from "./tools/forums.js";
import { registerMessageTools } from "./tools/messages.js";
import { registerModerationTools } from "./tools/moderation.js";
import { registerReadTools } from "./tools/read.js";
import { registerRoleTools } from "./tools/roles.js";

export function createServer(runtime: Runtime, profile: string): McpServer {
  const server = new McpServer({
    name: `central-discord-${profile}`,
    version: "0.1.0",
  });

  registerReadTools(server, runtime);
  registerMessageTools(server, runtime);
  registerChannelTools(server, runtime);
  registerForumTools(server, runtime);
  registerRoleTools(server, runtime);
  registerModerationTools(server, runtime);

  return server;
}
