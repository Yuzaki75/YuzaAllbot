const Plugin = require('../plugin');
const { EmbedBuilder } = require('discord.js');

/**
 * Example Plugin - Welcome Messages
 * This plugin demonstrates how to create a plugin with events
 */
class WelcomePlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'Welcome';
    this.version = '1.0.0';
    this.description = 'Send welcome messages to new members';
    this.author = 'YuzaAllbot';

    // Define events this plugin listens to
    this.events = {
      guildMemberAdd: this.onMemberJoin,
      guildCreate: this.onGuildJoin,
    };
  }

  async load() {
    this.log('Welcome plugin loaded');
  }

  async unload() {
    this.log('Welcome plugin unloaded');
  }

  /**
   * Handle new member join
   */
  async onMemberJoin(member) {
    if (!this.enabled) return;

    try {
      const welcomeChannelId = this.config.welcomeChannelId;
      if (!welcomeChannelId || welcomeChannelId === 'YOUR_WELCOME_CHANNEL_ID') {
        return;
      }

      const channel = member.guild.channels.cache.get(welcomeChannelId);
      if (!channel) {
        this.warn(`Welcome channel not found: ${welcomeChannelId}`);
        return;
      }

      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('Welcome!')
        .setDescription(`Welcome to **${member.guild.name}**, ${member.user}!`)
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Member Count', value: `${member.guild.memberCount}`, inline: true },
          { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true }
        )
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      this.log(`Sent welcome message to ${member.user.tag}`);
    } catch (error) {
      this.error(`Error sending welcome message: ${error.message}`);
    }
  }

  /**
   * Handle bot joining guild
   */
  async onGuildJoin(guild) {
    if (!this.enabled) return;

    try {
      // Find a suitable channel to send a message
      const channel = guild.systemChannel || guild.channels.cache.first();
      if (!channel) return;

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle('Thanks for inviting me!')
        .setDescription(`Hello! I'm a multi-purpose Discord bot with plugin support.\n\nUse \`/help\` to see available commands.`)
        .setThumbnail(this.client.user.displayAvatarURL({ dynamic: true }))
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      this.log(`Sent join message to guild: ${guild.name}`);
    } catch (error) {
      this.error(`Error sending join message: ${error.message}`);
    }
  }
}

module.exports = WelcomePlugin;
