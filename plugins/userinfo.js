const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

/**
 * User Info Plugin
 * Commands for getting information about users, servers, and the bot
 */
class UserInfoPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'UserInfo';
    this.version = '1.0.0';
    this.description = 'User and server information commands';
    this.author = 'YuzaAllbot';

    this.commands = [
      {
        name: 'user',
        data: new SlashCommandBuilder()
          .setName('user')
          .setDescription('Get user information')
          .addUserOption(option => option.setName('target').setDescription('User to check (optional)')),
        execute: this.userCommand.bind(this),
      },
      {
        name: 'avatar',
        data: new SlashCommandBuilder()
          .setName('avatar')
          .setDescription('Get user avatar')
          .addUserOption(option => option.setName('target').setDescription('User avatar to get (optional)')),
        execute: this.avatarCommand.bind(this),
      },
      {
        name: 'serverinfo',
        data: new SlashCommandBuilder()
          .setName('serverinfo')
          .setDescription('Get detailed server information'),
        execute: this.serverinfoCommand.bind(this),
      },
      {
        name: 'botinfo',
        data: new SlashCommandBuilder()
          .setName('botinfo')
          .setDescription('Get bot information'),
        execute: this.botinfoCommand.bind(this),
      },
    ];
  }

  async load() {
    this.log('User info commands loaded');
  }

  async unload() {
    this.log('User info commands unloaded');
  }

  /**
   * /user command - Get user info
   */
  async userCommand(interaction) {
    try {
      const target = interaction.options.getUser('target') || interaction.user;
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(`User Info: ${target.username}`)
        .setThumbnail(target.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Username', value: target.username, inline: true },
          { name: 'User ID', value: target.id, inline: true },
          { name: 'Bot', value: target.bot ? 'Yes' : 'No', inline: true },
          { name: 'Account Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:d>`, inline: false }
        );

      if (member) {
        embed.addFields(
          { name: 'Joined Server', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:d>`, inline: true },
          { name: 'Roles', value: member.roles.cache.size > 1 ? `${member.roles.cache.size - 1} roles` : 'No roles', inline: true }
        );
      }

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`User command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  /**
   * /avatar command - Get user avatar
   */
  async avatarCommand(interaction) {
    try {
      const target = interaction.options.getUser('target') || interaction.user;

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(`${target.username}'s Avatar`)
        .setImage(target.displayAvatarURL({ size: 512, dynamic: true }))
        .setURL(target.displayAvatarURL({ size: 512, dynamic: true }));

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Avatar command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  /**
   * /serverinfo command - Get server information
   */
  async serverinfoCommand(interaction) {
    try {
      const guild = interaction.guild;
      const botCount = guild.members.cache.filter(m => m.user.bot).size;
      const userCount = guild.members.cache.filter(m => !m.user.bot).size;

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(`📊 Server Information - ${guild.name}`)
        .setThumbnail(guild.iconURL({ dynamic: true }))
        .addFields(
          { name: 'Server Name', value: guild.name, inline: true },
          { name: 'Server ID', value: guild.id, inline: true },
          { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true },
          { name: 'Total Members', value: `${guild.memberCount}`, inline: true },
          { name: 'Users', value: `${userCount}`, inline: true },
          { name: 'Bots', value: `${botCount}`, inline: true },
          { name: 'Channels', value: `${guild.channels.cache.size}`, inline: true },
          { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
          { name: 'Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:d>`, inline: true },
          { name: 'Verification Level', value: guild.verificationLevel.toString(), inline: true },
          { name: 'Explicit Filter', value: guild.explicitContentFilter, inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Serverinfo command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  /**
   * /botinfo command - Get bot information
   */
  async botinfoCommand(interaction) {
    try {
      const client = this.client;
      const totalGuilds = client.guilds.cache.size;
      const totalUsers = client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);
      const uptime = Math.floor(client.uptime / 1000 / 60); // minutes

      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('🤖 Bot Information')
        .setThumbnail(client.user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Bot Name', value: client.user.username, inline: true },
          { name: 'Bot ID', value: client.user.id, inline: true },
          { name: 'Created', value: `<t:${Math.floor(client.user.createdTimestamp / 1000)}:d>`, inline: true },
          { name: 'Servers', value: `${totalGuilds}`, inline: true },
          { name: 'Total Users', value: `${totalUsers.toLocaleString()}`, inline: true },
          { name: 'Uptime', value: `${uptime} minutes`, inline: true },
          { name: 'API Ping', value: `${client.ws.ping}ms`, inline: true },
          { name: 'Powered By', value: this.config.powered_by || 'Yuzaki', inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Botinfo command error: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }
}

module.exports = UserInfoPlugin;
