const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

/**
 * Premium/Paid Role Plugin
 * Manage paid roles and premium memberships
 */
class PremiumPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'Premium';
    this.version = '1.0.0';
    this.description = 'Premium/Paid role management system';
    this.author = 'YuzaAllbot';

    this.commands = [
      {
        name: 'paid',
        data: new SlashCommandBuilder()
          .setName('paid')
          .setDescription('Grant a user premium paid rank')
          .addUserOption(option => option.setName('user').setDescription('User to give the paid rank to').setRequired(true))
          .addRoleOption(option => option.setName('role').setDescription('Role to assign (uses default if not specified)').setRequired(false))
          .addIntegerOption(option => option.setName('days').setDescription('Duration in days (default 30)').setMinValue(1).setMaxValue(365)),
        execute: this.paidCommand.bind(this),
      },
      {
        name: 'renew',
        data: new SlashCommandBuilder()
          .setName('renew')
          .setDescription('Renew or extend a user\'s paid role expiration')
          .addUserOption(option => option.setName('user').setDescription('User to renew').setRequired(true))
          .addIntegerOption(option => option.setName('days').setDescription('Days to add (default 30)').setMinValue(1).setMaxValue(365)),
        execute: this.renewCommand.bind(this),
      },
    ];

    this.events = {
      guildMemberRemove: this.onMemberRemove,
    };
  }

  async load() {
    this.log('Premium system loaded');
  }

  async unload() {
    this.log('Premium system unloaded');
  }

  /**
   * /paid command - Grant premium role
   */
  async paidCommand(interaction) {
    try {
      // Check if user has admin permissions
      if (!interaction.member.permissions.has('Administrator')) {
        return interaction.reply({ 
          content: '❌ You need administrator permissions!', 
          flags: MessageFlags.Ephemeral 
        });
      }

      const database = require('../database');
      const targetUser = interaction.options.getUser('user');
      const role = interaction.options.getRole('role');
      const days = interaction.options.getInteger('days') || 30;

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member) {
        return interaction.reply({ 
          content: '❌ User not found in this server!', 
          flags: MessageFlags.Ephemeral 
        });
      }

      // Get role to assign (use provided or default)
      let roleToAssign = role;
      if (!roleToAssign) {
        roleToAssign = interaction.guild.roles.cache.get(this.config.defaultPaidRoleId);
      }

      if (!roleToAssign) {
        return interaction.reply({ 
          content: '❌ Paid role not found! Please configure defaultPaidRoleId in config.', 
          flags: MessageFlags.Ephemeral 
        });
      }

      // Assign role
      await member.roles.add(roleToAssign);

      // Calculate expiration date
      const expirationDate = new Date();
      expirationDate.setDate(expirationDate.getDate() + days);

      // Store in database if method exists
      if (database.addPaidRole) {
        database.addPaidRole(interaction.guild.id, targetUser.id, roleToAssign.id, expirationDate);
      }

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Paid Role Granted')
        .addFields(
          { name: 'User', value: `${targetUser.username}`, inline: true },
          { name: 'Role', value: `${roleToAssign.name}`, inline: true },
          { name: 'Duration', value: `${days} days`, inline: true },
          { name: 'Expires', value: `<t:${Math.floor(expirationDate.getTime() / 1000)}:d>`, inline: false }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });

      // Try to DM user
      try {
        const dmEmbed = new EmbedBuilder()
          .setColor('#00FF00')
          .setTitle('🎉 Premium Access Granted!')
          .setDescription(`You now have the ${roleToAssign.name} role in ${interaction.guild.name}`)
          .addFields(
            { name: 'Duration', value: `${days} days`, inline: true },
            { name: 'Expires', value: `<t:${Math.floor(expirationDate.getTime() / 1000)}:d>`, inline: true }
          );

        await targetUser.send({ embeds: [dmEmbed] });
      } catch (err) {
        this.warn(`Could not DM user ${targetUser.tag}`);
      }
    } catch (error) {
      this.error(`Paid command error: ${error.message}`);
      await interaction.reply({ 
        content: '❌ An error occurred!', 
        flags: MessageFlags.Ephemeral 
      }).catch(() => {});
    }
  }

  /**
   * /renew command - Renew premium role
   */
  async renewCommand(interaction) {
    try {
      // Check if user has admin permissions
      if (!interaction.member.permissions.has('Administrator')) {
        return interaction.reply({ 
          content: '❌ You need administrator permissions!', 
          flags: MessageFlags.Ephemeral 
        });
      }

      const database = require('../database');
      const targetUser = interaction.options.getUser('user');
      const days = interaction.options.getInteger('days') || 30;

      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!member) {
        return interaction.reply({ 
          content: '❌ User not found in this server!', 
          flags: MessageFlags.Ephemeral 
        });
      }

      // Get paid role (default or from member)
      let paidRole = null;
      for (const role of member.roles.cache.values()) {
        if (role.id === this.config.defaultPaidRoleId) {
          paidRole = role;
          break;
        }
      }

      if (!paidRole) {
        return interaction.reply({ 
          content: '❌ User does not have a paid role!', 
          flags: MessageFlags.Ephemeral 
        });
      }

      // Calculate new expiration
      const newExpirationDate = new Date();
      newExpirationDate.setDate(newExpirationDate.getDate() + days);

      // Update in database if method exists
      if (database.renewPaidRole) {
        database.renewPaidRole(interaction.guild.id, targetUser.id, newExpirationDate);
      }

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Paid Role Renewed')
        .addFields(
          { name: 'User', value: `${targetUser.username}`, inline: true },
          { name: 'Role', value: `${paidRole.name}`, inline: true },
          { name: 'Added Days', value: `${days} days`, inline: true },
          { name: 'New Expiration', value: `<t:${Math.floor(newExpirationDate.getTime() / 1000)}:d>`, inline: false }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });

      // Try to DM user
      try {
        const dmEmbed = new EmbedBuilder()
          .setColor('#00FF00')
          .setTitle('🔄 Premium Access Renewed!')
          .setDescription(`Your ${paidRole.name} role has been extended in ${interaction.guild.name}`)
          .addFields(
            { name: 'Added', value: `${days} days`, inline: true },
            { name: 'New Expiration', value: `<t:${Math.floor(newExpirationDate.getTime() / 1000)}:d>`, inline: true }
          );

        await targetUser.send({ embeds: [dmEmbed] });
      } catch (err) {
        this.warn(`Could not DM user ${targetUser.tag}`);
      }
    } catch (error) {
      this.error(`Renew command error: ${error.message}`);
      await interaction.reply({ 
        content: '❌ An error occurred!', 
        flags: MessageFlags.Ephemeral 
      }).catch(() => {});
    }
  }

  /**
   * Handle member remove - remove from premium tracking if exists
   */
  async onMemberRemove(member) {
    if (!this.enabled) return;

    try {
      const database = require('../database');
      
      if (database.removePaidRole) {
        database.removePaidRole(member.guild.id, member.user.id);
      }
    } catch (error) {
      this.error(`Member remove error: ${error.message}`);
    }
  }
}

module.exports = PremiumPlugin;
