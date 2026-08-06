import "dotenv/config";
import { deployCommands } from "./registerCommands.js";

async function main(): Promise<void> {
  const count = await deployCommands();
  console.log(`Desplegados ${count} comandos`);
}

main().catch((err) => {
  console.error("Fallo el deploy de comandos", err);
  process.exit(1);
});
