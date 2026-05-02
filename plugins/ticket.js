const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');

/**
 * Ticket System Plugin
 * Comprehensive ticket management system with support for multiple ticket types
 */
class TicketPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'Ticket';
    this.version = '1.0.0';
    this.description = 'Support ticket system with multiple ticket types';
    this.author = 'YuzaAllbot';

    this.commands = [];
    this.events = {
      ready: this.setupTicketPanel,
    };
  }

  async load() {
    this.log('Ticket system loaded');
  }

  async unload() {
    this.log('Ticket system unloaded');
  }

  /**
   * Setup the ticket panel on bot ready
   */
  async setupTicketPanel() {
    if (!this.enabled) return;

    try {
      const client = this.client;
      const config = this.config;

      if (!config.ticketPanelChannelId || config.ticketPanelChannelId === 'YOUR_PANEL_CHANNEL_ID') {
        return;
      }

      const panelChannel = client.channels.cache.get(config.ticketPanelChannelId);
      if (!panelChannel) {
        this.warn(`Ticket panel channel ${config.ticketPanelChannelId} not found`);
        return;
      }

      // Check if panel already exists
      try {
        const messages = await panelChannel.messages.fetch({ limit: 50 });
        const panelExists = messages.some(m => m.author.id === client.user.id && m.embeds.length > 0 && m.embeds[0].title === '🎫 Support Tickets');
        if (panelExists) {
          this.log('Ticket panel already exists');
          return;
        }
      } catch (err) {
        this.warn('Could not check for existing panel');
      }

      // Create ticket panel
      await this.createTicketPanel(panelChannel);
    } catch (error) {
      this.error(`Setup error: ${error.message}`);
    }
  }

  /**
   * Create the ticket panel embed
   */
  async createTicketPanel(panelChannel) {
    try {
      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle('🎫 Support Tickets')
        .setDescription('Click a button below to create a support ticket for your issue.')
        .addFields(
          { name: '📝 Bug Report', value: 'Report a bug or issue with the service', inline: true },
          { name: '💰 Buy Plans', value: 'Purchase a plan or addon', inline: true },
          { name: '❓ General Support', value: 'Get help with any questions', inline: true }
        );

      const buttonRow = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('ticket_bug_report')
            .setLabel('🐛 Bug Report')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId('ticket_buy_plan')
            .setLabel('💰 Buy Plans')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId('ticket_general_support')
            .setLabel('❓ Support')
            .setStyle(ButtonStyle.Primary)
        );

      await panelChannel.send({ embeds: [embed], components: [buttonRow] });
      this.log('Ticket panel created successfully');
    } catch (error) {
      this.error(`Failed to create panel: ${error.message}`);
    }
  }

  /**
   * Create a ticket channel
   */
  async createTicketChannel(guild, user, ticketId, ticketType, topic) {
    try {
      const config = this.config;

      // Validate category exists
      const category = guild.channels.cache.get(config.ticketCategoryId);
      if (!category || category.type !== 4) {
        throw new Error('Ticket category does not exist or is not a valid category channel.');
      }

      // Build permission overwrites
      const permissionOverwrites = [
        {
          id: guild.id,
          type: 'role',
          deny: ['ViewChannel'],
        },
        {
          id: user.id,
          type: 'user',
          allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
        },
      ];

      // Add support staff role if configured
      if (config.supportStaffRoleId && config.supportStaffRoleId !== 'YOUR_SUPPORT_STAFF_ROLE_ID') {
        permissionOverwrites.push({
          id: config.supportStaffRoleId,
          type: 'role',
          allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
        });
      }

      // Create the channel
      const channel = await guild.channels.create({
        name: `ticket-${user.username.toLowerCase()}-${ticketId.substring(0, 5)}`,
        type: 0,
        topic: topic,
        parent: config.ticketCategoryId,
        permissionOverwrites: permissionOverwrites,
      });

      this.log(`Ticket channel created: ${channel.name}`);
      return channel;
    } catch (error) {
      this.error(`Error creating ticket channel: ${error.message}`);
      throw error;
    }
  }

  /**
   * Handle ticket button clicks
   */
  async handleTicketButton(interaction, ticketType) {
    try {
      if (!interaction.guild) {
        return interaction.reply('❌ This command can only be used in a server!');
      }

      let modal;

      if (ticketType === 'bug_report') {
        modal = new ModalBuilder()
          .setCustomId('ticket_bug_report_modal')
          .setTitle('Report a Bug');

        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('bug_title')
              .setLabel('Bug Title')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('bug_description')
              .setLabel('Bug Description')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true)
          )
        );
      } else if (ticketType === 'buy_plan') {
        modal = new ModalBuilder()
          .setCustomId('ticket_buy_plan_modal')
          .setTitle('Purchase a Plan');

        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('plan_type')
              .setLabel('Plan Type')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('plan_details')
              .setLabel('Additional Details')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(false)
          )
        );
      } else {
        modal = new ModalBuilder()
          .setCustomId('ticket_general_support_modal')
          .setTitle('General Support');

        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('support_subject')
              .setLabel('Subject')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('support_message')
              .setLabel('Message')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true)
          )
        );
      }

      await interaction.showModal(modal);
    } catch (error) {
      this.error(`Button handler error: ${error.message}`);
      await interaction.reply({ content: '❌ An error occurred!', flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }

  /**
   * Handle ticket close
   */
  async handleTicketClose(interaction, ticketId) {
    try {
      if (!interaction.member.permissions.has('ManageChannels')) {
        return interaction.reply({ content: '❌ You need permission to close tickets!', flags: MessageFlags.Ephemeral });
      }

      const database = require('../database');
      database.closeTicket(ticketId);

      const embed = new EmbedBuilder()
        .setColor('#FF6B6B')
        .setTitle('🎫 Ticket Closed')
        .setDescription('This ticket has been closed.')
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });

      // Delete channel after 5 seconds
      setTimeout(() => {
        interaction.channel.delete('Ticket closed').catch(() => {});
      }, 5000);
    } catch (error) {
      this.error(`Close error: ${error.message}`);
    }
  }

  /**
   * Handle ticket claim
   */
  async handleTicketClaim(interaction, ticketId) {
    try {
      if (!interaction.member.permissions.has('ManageChannels')) {
        return interaction.reply({ content: '❌ You need permission to claim tickets!', flags: MessageFlags.Ephemeral });
      }

      const database = require('../database');
      database.updateTicket(ticketId, { claimedBy: interaction.user.id, claimedAt: new Date() });

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Ticket Claimed')
        .setDescription(`Ticket claimed by ${interaction.user.tag}`)
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Claim error: ${error.message}`);
    }
  }
}

module.exports = TicketPlugin;
