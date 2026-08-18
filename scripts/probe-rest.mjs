const token = process.env.DISCORD_TOKEN || process.env.PROBE_TOKEN;
if (!token) {
  console.log("NO_TOKEN");
  process.exit(1);
}

const paths = [
  ["/api/v10/gateway/bot", "GET"],
  ["/api/v10/users/@me", "GET"],
  ["/api/v10/gateway", "GET"],
];

for (const [p, method] of paths) {
  const s = Date.now();
  try {
    const res = await fetch("https://discord.com" + p, {
      method,
      headers: { Authorization: "Bot " + token },
    });
    const ms = Date.now() - s;
    const body = await res.text();
    console.log(
      p,
      "->",
      res.status,
      "in",
      ms,
      "ms",
      "|",
      body.slice(0, 120).replace(/\n/g, " "),
    );
  } catch (e) {
    console.log(p, "-> ERR", (e && e.message ? e.message : String(e)).slice(0, 120));
  }
  await new Promise((r) => setTimeout(r, 1100));
}
process.exit(0);