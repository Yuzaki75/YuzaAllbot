const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

/**
 * Template Plugin
 * Copy this file and customize it to create your own plugin
 * 
 * Important: 
 * - Rename this file to something meaningful (e.g., yourfeature.js)
 * - Update the class name to match (e.g., YourFeaturePlugin)
 * - Update the metadata (name, version, description, author)
 * - Add your commands and events
 */
class TemplatePlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    // ===== PLUGIN METADATA =====
    this.name = 'Template';
    this.version = '1.0.0';
    this.description = 'A template plugin showing how to create plugins';
    this.author = 'Your Name';

    // ===== PLUGIN COMMANDS =====
    // Add your slash commands here
    this.commands = [
      {
        name: 'template',
        data: new SlashCommandBuilder()
          .setName('template')
          .setDescription('An example template command')
          .addStringOption(option =>
            option.setName('text')
              .setDescription('Some text input')
              .setRequired(true)
          ),
        execute: this.templateCommand.bind(this),
      },
    ];

    // ===== PLUGIN EVENTS =====
    // Add your event listeners here
    // Available events: messageCreate, guildMemberAdd, guildMemberRemove, etc.
    this.events = {
      // Example: messageCreate: this.onMessage,
      // Example: guildMemberAdd: this.onMemberJoin,
    };
  }

  // ===== LIFECYCLE METHODS =====

  async load() {
    this.log('Plugin loaded successfully!');
    // Initialize your plugin resources here
  }

  async unload() {
    this.log('Plugin unloaded, cleaning up resources...');
    // Clean up resources here
  }

  // ===== COMMAND HANDLERS =====

  /**
   * Template command handler
   */
  async templateCommand(interaction) {
    try {
      const text = interaction.options.getString('text');

      const embed = new EmbedBuilder()
        .setColor('#0099FF')
        .setTitle('✨ Template Command')
        .setDescription(`You said: ${text}`)
        .setFooter({ text: 'Powered by Template Plugin' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      this.error(`Command failed: ${error.message}`);
      await interaction.reply('❌ An error occurred!').catch(() => {});
    }
  }

  // ===== EVENT HANDLERS =====

  /**
   * Example message event handler
   * Uncomment this and add it to this.events to use
   */
  async onMessage(message) {
    if (!this.enabled) return;
    if (message.author.bot) return;

    this.log(`Message from ${message.author.tag}: ${message.content.substring(0, 50)}`);
    // Handle message here
  }

  /**
   * Example member join event handler
   * Uncomment this and add it to this.events to use
   */
  async onMemberJoin(member) {
    if (!this.enabled) return;

    this.log(`${member.user.tag} joined ${member.guild.name}`);
    // Handle member join here
  }
}

module.exports = TemplatePlugin;
