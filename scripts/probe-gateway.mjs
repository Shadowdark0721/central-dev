const token = process.env.DISCORD_TOKEN || process.env.PROBE_TOKEN;
if (!token) {
  console.log("NO_TOKEN");
  process.exit(1);
}

const ws = new WebSocket("wss://gateway.discord.gg/?v=10&encoding=json");
const timer = setTimeout(() => {
  console.log("TIMEOUT_NO_RESPONSE");
  ws.terminate();
  process.exit(2);
}, 20000);

ws.onopen = () => {
  console.log("WS_OPEN");
  const props = { os: "linux", browser: "probe", device: "probe" };
  ws.send(
    JSON.stringify({ op: 2, d: { token, intents: 32767, properties: props } }),
  );
};

ws.onmessage = (event) => {
  const m = JSON.parse(event.data);
  console.log("MSG op=" + m.op + " t=" + (m.t || ""));
  if (m.op === 10) {
    console.log("HELLO_OK");
    clearTimeout(timer);
  }
  if (m.op === 0) {
    console.log("READY_USER=" + m.d.user.username);
    process.exit(0);
  }
  if (m.op === 9) {
    console.log("INVALID_SESSION resumable=" + m.d);
    process.exit(1);
  }
};

ws.onerror = (e) => {
  console.log("WS_ERR");
  clearTimeout(timer);
  process.exit(1);
};