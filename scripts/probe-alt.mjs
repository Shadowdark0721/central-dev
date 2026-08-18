const token = process.env.DISCORD_TOKEN || process.env.PROBE_TOKEN;
if (!token) {
  console.log("NO_TOKEN");
  process.exit(1);
}

const hosts = [
  "https://discord.com/api/v10/users/@me",
  "https://canary.discord.com/api/v10/users/@me",
  "https://ptb.discord.com/api/v10/users/@me",
  "https://discordapp.com/api/v10/users/@me",
];

for (const u of hosts) {
  const s = Date.now();
  try {
    const res = await fetch(u, {
      headers: { Authorization: "Bot " + token },
    });
    const ms = Date.now() - s;
    const body = await res.text();
    console.log(
      u,
      "->",
      res.status,
      "in",
      ms,
      "ms",
      "|",
      body.slice(0, 90).replace(/\n/g, " "),
    );
  } catch (e) {
    console.log(u, "-> ERR", (e && e.message ? e.message : String(e)).slice(0, 120));
  }
  await new Promise((r) => setTimeout(r, 1100));
}
process.exit(0);