const http = require('http');

let discordClient = null;
let server = null;

function setDiscordClient(client) {
  discordClient = client;
}

function startDashboard() {
  if (server) return server;

  const port = Number(process.env.DASHBOARD_PORT || 3001);

  server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.url === '/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        botReady: Boolean(discordClient && discordClient.user),
        guilds: discordClient ? discordClient.guilds.cache.size : 0,
        uptimeMs: discordClient && discordClient.uptime ? discordClient.uptime : 0
      }));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('YuzaAllbot dashboard online');
  });

  server.listen(port, () => {
    console.log(`Dashboard server listening on port ${port}`);
  });

  server.on('error', (error) => {
    console.error('Dashboard server error:', error.message);
  });

  return server;
}

module.exports = {
  startDashboard,
  setDiscordClient
};
