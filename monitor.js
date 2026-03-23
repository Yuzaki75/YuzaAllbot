const net = require('net');
const fs = require('fs');
const path = require('path');

// Load config
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

class UptimeMonitor {
  constructor() {
    this.services = config.services.map((service) => ({
      name: service.name,
      host: service.host,
      port: service.port,
      region: service.region,
      ping: 0,
      status: 'UP',
      uptime1h: service.uptime1h,
      uptime24h: service.uptime24h,
      uptimeTotal: service.uptimeTotal,
      lastCheck: new Date(),
      upSince: new Date(
        Date.now() -
          service.uptimeSinceDays * 24 * 60 * 60 * 1000 -
          service.uptimeSinceHours * 60 * 60 * 1000 -
          service.uptimeSinceMinutes * 60 * 1000
      ),
    }));
  }

  // Check if port is open (online) or closed (offline)
  async checkPort(host, port) {
    return new Promise((resolve) => {
      const socket = net.createConnection({ host, port, timeout: config.checkTimeout });
      const startTime = Date.now();

      socket.on('connect', () => {
        const ping = Date.now() - startTime;
        socket.destroy();
        resolve({ ping, status: 'UP' });
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({ ping: 0, status: 'DOWN' });
      });

      socket.on('error', () => {
        resolve({ ping: 0, status: 'DOWN' });
      });
    });
  }

  // Check all services
  async checkAll() {
    for (const service of this.services) {
      const result = await this.checkPort(service.host, service.port);
      service.ping = result.ping;
      service.status = result.status;
      service.lastCheck = new Date();
    }
  }

  // Get formatted uptime string
  getUptimeString(date) {
    const now = new Date();
    const diff = now - date;

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

    if (days > 0) {
      return `${days}d ${hours}h`;
    } else if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else {
      return `${minutes}m`;
    }
  }

  // Get all services
  getServices() {
    return this.services;
  }

  // Get a specific service
  getService(name) {
    return this.services.find((s) => s.name.toLowerCase() === name.toLowerCase());
  }

  // Add a custom service
  addService(name, host, port, region) {
    this.services.push({
      name,
      host,
      port: port || 80,
      region: region || '🗺️ Node',
      ping: 0,
      status: 'UNKNOWN',
      uptime1h: 100,
      uptime24h: 100,
      uptimeTotal: 100,
      lastCheck: new Date(),
      upSince: new Date(),
    });
  }
}

module.exports = new UptimeMonitor();
