const { EmbedBuilder, SlashCommandBuilder } = require('discord.js');

module.exports = {
  name: 'utility',
  slashCommands: [
    new SlashCommandBuilder().setName('ping').setDescription('Show bot latency'),
    new SlashCommandBuilder().setName('uptime').setDescription('Show bot uptime'),
    new SlashCommandBuilder().setName('status').setDescription('Show basic bot status'),
    new SlashCommandBuilder().setName('help').setDescription('Show available plugin commands')
  ],
  commands: {
    async ping(interaction) {
      const wsPing = interaction.client.ws.ping;
      await interaction.reply(`Pong. Gateway ping: ${wsPing}ms`);
    },

    async uptime(interaction) {
      const uptimeMs = interaction.client.uptime || 0;
      const totalSeconds = Math.floor(uptimeMs / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;

      await interaction.reply(`Uptime: ${days}d ${hours}h ${minutes}m ${seconds}s`);
    },

    async status(interaction) {
      const embed = new EmbedBuilder()
        .setColor('#00b894')
        .setTitle('Bot Status')
        .addFields(
          { name: 'Guilds', value: String(interaction.client.guilds.cache.size), inline: true },
          { name: 'Users (cached)', value: String(interaction.client.users.cache.size), inline: true },
          { name: 'Gateway Ping', value: `${interaction.client.ws.ping}ms`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    },

    async help(interaction) {
      const embed = new EmbedBuilder()
        .setColor('#0984e3')
        .setTitle('Plugin Commands')
        .setDescription([
          '/ping, /uptime, /status, /help',
          '/user, /avatar, /serverinfo, /botinfo',
          '/8ball, /dice, /flip, /joke'
        ].join('\n'));

      await interaction.reply({ embeds: [embed], ephemeral: true });
    }
  }
};
