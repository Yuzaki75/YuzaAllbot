const fs = require('fs');
const path = require('path');

class PluginManager {
  constructor(client, config) {
    this.client = client;
    this.config = config || {};
    this.plugins = [];
    this.commandMap = new Map();
    this.pluginsDir = path.join(__dirname, 'plugins');
  }

  async loadAllPlugins() {
    this.plugins = [];
    this.commandMap.clear();

    if (!fs.existsSync(this.pluginsDir)) {
      fs.mkdirSync(this.pluginsDir, { recursive: true });
      return;
    }

    const pluginFiles = fs
      .readdirSync(this.pluginsDir)
      .filter((file) => file.endsWith('.js') && !file.startsWith('_'));

    for (const fileName of pluginFiles) {
      const pluginPath = path.join(this.pluginsDir, fileName);

      try {
        delete require.cache[require.resolve(pluginPath)];
        const plugin = require(pluginPath);

        if (!plugin || typeof plugin !== 'object') {
          console.warn(`Skipping plugin ${fileName}: invalid export.`);
          continue;
        }

        this.plugins.push(plugin);

        if (plugin.commands && typeof plugin.commands === 'object') {
          for (const [commandName, handler] of Object.entries(plugin.commands)) {
            if (typeof handler === 'function') {
              this.commandMap.set(commandName.toLowerCase(), {
                plugin,
                handler
              });
            }
          }
        }

        if (typeof plugin.onLoad === 'function') {
          await plugin.onLoad({
            client: this.client,
            config: this.config,
            manager: this
          });
        }

        console.log(`Loaded plugin: ${plugin.name || fileName}`);
      } catch (error) {
        console.error(`Failed to load plugin ${fileName}:`, error.message);
      }
    }
  }

  getAllPlugins() {
    return [...this.plugins];
  }

  getAllSlashCommands() {
    const slashCommands = [];

    for (const plugin of this.plugins) {
      if (Array.isArray(plugin.slashCommands)) {
        slashCommands.push(...plugin.slashCommands);
      }
    }

    return slashCommands;
  }

  async executeCommand(commandName, interaction) {
    const command = this.commandMap.get(String(commandName).toLowerCase());
    if (!command) return null;

    return command.handler(interaction, {
      client: this.client,
      config: this.config,
      manager: this,
      plugin: command.plugin
    });
  }

  async executeEvent(eventName, ...args) {
    for (const plugin of this.plugins) {
      if (!plugin.events || typeof plugin.events[eventName] !== 'function') {
        continue;
      }

      try {
        await plugin.events[eventName](...args, {
          client: this.client,
          config: this.config,
          manager: this,
          plugin
        });
      } catch (error) {
        console.error(`Plugin event error [${plugin.name || 'unknown'}:${eventName}]`, error.message);
      }
    }
  }
}

module.exports = PluginManager;
