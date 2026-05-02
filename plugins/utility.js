const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

/**
 * Utility Plugin
 * Core utility commands like ping, uptime, status, help
 */
class UtilityPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'Utility';
    this.version = '1.0.0';
    this.description = 'Core utility commands';
    this.author = 'YuzaAllbot';

    this.commands = [
      {
        name: 'ping',
        data: new SlashCommandBuilder()
          .setName('ping')
          .setDescription('Check bot latency'),
        execute: this.pingCommand.bind(this),
      },
      {
        name: 'uptime',
        data: new SlashCommandBuilder()
          .setName('uptime')
          .setDescription('Show service uptime status'),
        execute: this.uptimeCommand.bind(this),
      },
      {
        name: 'status',
        data: new SlashCommandBuilder()
          .setName('status')
          .setDescription('Quick status check of all services'),
        execute: this.statusCommand.bind(this),
      },
      {
        name: 'help',
        data: new SlashCommandBuilder()
          .setName('help')
          .setDescription('Show all available commands'),
        execute: this.helpCommand.bind(this),
      },
    ];
  }

  async load() {
    this.log('Utility commands loaded');
  }

  async unload() {
    this.log('Utility commands unloaded');
  }

  /**
   * /ping command - Check bot latency
   */
  async pingCommand(interaction) {
    try {
      const latency = Date.now() - interaction.createdTimestamp;
      const apiLatency = Math.round(this.client.ws.ping);
      
      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('🏓 Pong!')
        .addFields(
          { name: 'Message Latency', value: `${latency}ms`, inline: true },
          { name: 'API Latency', value: `${apiLatency}ms`, inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Ping command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  /**
   * /uptime command - Show service uptime
   */
  async uptimeCommand(interaction) {
    try {
      const monitor = require('../monitor');
      const services = monitor.getServices();
      
      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('🧊 Uptime Monitor')
        .setDescription('Service Status & Performance')
        .setThumbnail(this.client.user.displayAvatarURL());

      const regions = {};
      for (const service of services) {
        if (!regions[service.region]) regions[service.region] = [];
        regions[service.region].push(service);
      }

      for (const [region, regionServices] of Object.entries(regions)) {
        let fieldValue = '';
        for (const service of regionServices) {
          const statusEmoji = service.status === 'UP' ? '🟢' : '🔴';
          const uptimeStr = monitor.getUptimeString(service.upSince);
          fieldValue += `${statusEmoji} **${service.name}**\n`;
          fieldValue += `• ping: ${service.ping}ms • 1h: ${service.uptime1h}% • 24h: ${service.uptime24h}%\n`;
          fieldValue += `• status: ${service.status} for ${uptimeStr}\n\n`;
        }
        if (fieldValue) {
          embed.addFields({ name: region, value: fieldValue, inline: false });
        }
      }

      embed.setFooter({ text: `Powered by ${this.config.powered_by || 'Yuzaki'}` });
      embed.setTimestamp();
      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Uptime command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  /**
   * /status command - Quick status check
   */
  async statusCommand(interaction) {
    try {
      const monitor = require('../monitor');
      const services = monitor.getServices();
      const upServices = services.filter((s) => s.status === 'UP').length;
      const downServices = services.length - upServices;
      const avgPing = Math.round(services.reduce((a, b) => a + b.ping, 0) / (services.length || 1));

      const embed = new EmbedBuilder()
        .setColor(downServices === 0 ? '#00ff00' : '#ff6600')
        .setTitle('📊 System Status')
        .addFields(
          { name: 'Services Online', value: `🟢 ${upServices}/${services.length}`, inline: true },
          { name: 'Services Down', value: `🔴 ${downServices}/${services.length}`, inline: true },
          { name: 'Average Ping', value: `${avgPing}ms`, inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Status command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  /**
   * /help command - Show available commands
   */
  async helpCommand(interaction) {
    try {
      const pluginManager = this.client.pluginManager;
      const allPlugins = pluginManager.getAllPlugins();
      
      let commandCount = 0;
      let eventCount = 0;
      
      for (const plugin of allPlugins) {
        if (plugin.commands) commandCount += plugin.commands.length;
        if (plugin.events) eventCount += Object.keys(plugin.events).length;
      }

      const embed = new EmbedBuilder()
        .setColor('#0099FF')
        .setTitle('📚 Help & Commands')
        .setDescription('This bot is powered by a modular plugin system!\n\n' +
          'Use slash commands (`/`) to interact with the bot. Some key commands:')
        .addFields(
          { name: '📊 Information', value: '`/ping` - Check bot latency\n`/status` - System status\n`/user` - User info\n`/botinfo` - Bot information', inline: true },
          { name: '🎮 Fun', value: '`/8ball` - Magic 8 ball\n`/dice` - Roll dice\n`/flip` - Flip coin\n`/joke` - Random joke', inline: true },
          { name: '🔧 System', value: `Total Commands: **${commandCount}**\nTotal Plugins: **${allPlugins.length}**\nEvent Types: **${eventCount}**`, inline: false },
          { name: '📋 More Help', value: 'Use `/plugins list` to see all loaded plugins\nUse `/plugins info <name>` for plugin details', inline: false }
        )
        .setFooter({ text: 'Powered by Yuzaki' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Help command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }
}

module.exports = UtilityPlugin;
