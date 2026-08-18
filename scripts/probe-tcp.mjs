console.log("TCP_TEST_START");
const net = require("net");
const s = net.connect(443, "gateway.discord.gg", () => {
  console.log("TCP443_OK");
  s.destroy();
  process.exit(0);
});
s.on("error", (e) => {
  console.log("TCP443_ERR " + e.message);
  process.exit(1);
});
setTimeout(() => {
  console.log("TCP443_TIMEOUT");
  process.exit(2);
}, 15000);