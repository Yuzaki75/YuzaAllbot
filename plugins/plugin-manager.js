const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

/**
 * Plugins Management Plugin
 * Provides commands to manage and view plugins
 */
class PluginManagerPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'PluginManager';
    this.version = '1.0.0';
    this.description = 'Plugin management commands';
    this.author = 'YuzaAllbot';

    this.commands = [
      {
        name: 'plugins',
        data: new SlashCommandBuilder()
          .setName('plugins')
          .setDescription('List and manage plugins')
          .addSubcommand(sub =>
            sub.setName('list')
              .setDescription('List all loaded plugins')
          )
          .addSubcommand(sub =>
            sub.setName('info')
              .setDescription('Get info about a plugin')
              .addStringOption(option =>
                option.setName('plugin')
                  .setDescription('Plugin name')
                  .setRequired(true)
              )
          )
          .addSubcommand(sub =>
            sub.setName('enable')
              .setDescription('Enable a plugin')
              .addStringOption(option =>
                option.setName('plugin')
                  .setDescription('Plugin name')
                  .setRequired(true)
              )
          )
          .addSubcommand(sub =>
            sub.setName('disable')
              .setDescription('Disable a plugin')
              .addStringOption(option =>
                option.setName('plugin')
                  .setDescription('Plugin name')
                  .setRequired(true)
              )
          ),
        execute: this.handlePluginCommand.bind(this),
      },
    ];
  }

  async load() {
    this.log('Plugin Manager loaded');
  }

  async unload() {
    this.log('Plugin Manager unloaded');
  }

  /**
   * Handle plugin management commands
   */
  async handlePluginCommand(interaction) {
    // Get plugin manager from client
    const pluginManager = this.client.pluginManager;
    if (!pluginManager) {
      return interaction.reply('❌ Plugin manager not initialized');
    }

    // Check if user is admin
    if (!interaction.member.permissions.has('ADMINISTRATOR')) {
      return interaction.reply('❌ You need administrator permissions to use this command');
    }

    const subcommand = interaction.options.getSubcommand();

    switch (subcommand) {
      case 'list':
        return this.listPlugins(interaction, pluginManager);
      case 'info':
        return this.pluginInfo(interaction, pluginManager);
      case 'enable':
        return this.enablePlugin(interaction, pluginManager);
      case 'disable':
        return this.disablePlugin(interaction, pluginManager);
    }
  }

  /**
   * List all plugins
   */
  async listPlugins(interaction, pluginManager) {
    const plugins = pluginManager.listPlugins();

    if (plugins.length === 0) {
      return interaction.reply('❌ No plugins loaded');
    }

    let description = '';
    for (const plugin of plugins) {
      const status = plugin.enabled ? '✅' : '❌';
      description += `${status} **${plugin.name}** v${plugin.version}\n`;
    }

    const embed = new EmbedBuilder()
      .setColor('#0099FF')
      .setTitle(`📦 Loaded Plugins (${plugins.length})`)
      .setDescription(description)
      .setFooter({ text: 'Use /plugins info <plugin> for more details' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }

  /**
   * Get plugin info
   */
  async pluginInfo(interaction, pluginManager) {
    const pluginName = interaction.options.getString('plugin');
    const info = pluginManager.getPluginInfo(pluginName);

    if (!info) {
      return interaction.reply(`❌ Plugin "${pluginName}" not found`);
    }

    const embed = new EmbedBuilder()
      .setColor('#0099FF')
      .setTitle(`📦 Plugin: ${info.name}`)
      .addFields(
        { name: 'Version', value: info.version, inline: true },
        { name: 'Author', value: info.author, inline: true },
        { name: 'Status', value: info.enabled ? '✅ Enabled' : '❌ Disabled', inline: true },
        { name: 'Description', value: info.description },
        { name: 'Commands', value: `${info.commands}`, inline: true },
        { name: 'Events', value: `${info.events}`, inline: true }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }

  /**
   * Enable a plugin
   */
  async enablePlugin(interaction, pluginManager) {
    const pluginName = interaction.options.getString('plugin');
    const plugin = pluginManager.plugins.get(pluginName);

    if (!plugin) {
      return interaction.reply(`❌ Plugin "${pluginName}" not found`);
    }

    if (plugin.enabled) {
      return interaction.reply(`⚠️ Plugin "${pluginName}" is already enabled`);
    }

    plugin.enable();
    const embed = new EmbedBuilder()
      .setColor('#00FF00')
      .setTitle('✅ Plugin Enabled')
      .setDescription(`Plugin "${pluginName}" has been enabled`)
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }

  /**
   * Disable a plugin
   */
  async disablePlugin(interaction, pluginManager) {
    const pluginName = interaction.options.getString('plugin');
    const plugin = pluginManager.plugins.get(pluginName);

    if (!plugin) {
      return interaction.reply(`❌ Plugin "${pluginName}" not found`);
    }

    if (!plugin.enabled) {
      return interaction.reply(`⚠️ Plugin "${pluginName}" is already disabled`);
    }

    plugin.disable();
    const embed = new EmbedBuilder()
      .setColor('#FF6B6B')
      .setTitle('❌ Plugin Disabled')
      .setDescription(`Plugin "${pluginName}" has been disabled`)
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }
}

module.exports = PluginManagerPlugin;
