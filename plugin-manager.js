const fs = require('fs');
const path = require('path');
const Plugin = require('./plugin');

/**
 * PluginManager - Handles loading, unloading, and managing plugins
 */
class PluginManager {
  constructor(client, config) {
    this.client = client;
    this.config = config;
    this.plugins = new Map();
    this.pluginsDir = path.join(__dirname, 'plugins');
    this.commandRegistry = new Map();
    this.eventRegistry = new Map();
  }

  /**
   * Load all plugins from the plugins directory
   */
  async loadAllPlugins() {
    if (!fs.existsSync(this.pluginsDir)) {
      fs.mkdirSync(this.pluginsDir);
      console.log(`📁 Created plugins directory: ${this.pluginsDir}`);
      return;
    }

    const files = fs.readdirSync(this.pluginsDir).filter(f => f.endsWith('.js'));
    
    if (files.length === 0) {
      console.log('⚠️  No plugins found in plugins directory');
      return;
    }

    console.log(`\n📦 Loading ${files.length} plugin(s)...\n`);

    for (const file of files) {
      try {
        await this.loadPlugin(file);
      } catch (error) {
        console.error(`❌ Failed to load plugin ${file}:`, error.message);
      }
    }

    console.log(`\n✅ Plugin loading complete! Loaded ${this.plugins.size} plugin(s)\n`);
  }

  /**
   * Load a single plugin by filename
   */
  async loadPlugin(filename) {
    const pluginPath = path.join(this.pluginsDir, filename);
    const pluginName = path.basename(filename, '.js');

    try {
      // Clear require cache to allow reload
      delete require.cache[require.resolve(pluginPath)];

      const PluginClass = require(pluginPath);

      if (!PluginClass.prototype instanceof Plugin) {
        throw new Error('Plugin must extend the Plugin base class');
      }

      const plugin = new PluginClass(this.client, this.config);

      // Load the plugin
      await plugin.load();

      // Register commands
      if (plugin.commands && Array.isArray(plugin.commands)) {
        for (const command of plugin.commands) {
          this.registerCommand(pluginName, command);
        }
      }

      // Register events
      if (plugin.events && typeof plugin.events === 'object') {
        for (const [eventName, handler] of Object.entries(plugin.events)) {
          this.registerEvent(pluginName, eventName, handler);
        }
      }

      this.plugins.set(pluginName, plugin);
      console.log(`✅ Plugin loaded: ${pluginName} v${plugin.version}`);
    } catch (error) {
      throw new Error(`Failed to load plugin from ${filename}: ${error.message}`);
    }
  }

  /**
   * Register a command from a plugin
   */
  registerCommand(pluginName, command) {
    if (!command.name || !command.execute) {
      throw new Error(`Invalid command in plugin ${pluginName}`);
    }

    const commandKey = command.name.toLowerCase();
    if (!this.commandRegistry.has(commandKey)) {
      this.commandRegistry.set(commandKey, { pluginName, command });
    } else {
      console.warn(`⚠️  Command "${commandKey}" already registered, skipping from plugin ${pluginName}`);
    }
  }

  /**
   * Register an event from a plugin
   */
  registerEvent(pluginName, eventName, handler) {
    if (!this.eventRegistry.has(eventName)) {
      this.eventRegistry.set(eventName, []);
    }

    this.eventRegistry.get(eventName).push({
      pluginName,
      handler: handler.bind(this.plugins.get(pluginName)),
    });
  }

  /**
   * Get a command by name
   */
  getCommand(name) {
    return this.commandRegistry.get(name.toLowerCase());
  }

  /**
   * Get all commands for slash command registration
   */
  getAllSlashCommands() {
    const commands = [];
    for (const { command } of this.commandRegistry.values()) {
      if (command.data) {
        commands.push(command.data);
      }
    }
    return commands;
  }

  /**
   * Get all event handlers for a specific event
   */
  getEventHandlers(eventName) {
    return this.eventRegistry.get(eventName) || [];
  }

  /**
   * Execute all handlers for an event
   */
  async executeEvent(eventName, ...args) {
    const handlers = this.getEventHandlers(eventName);
    for (const { pluginName, handler } of handlers) {
      try {
        await handler(...args);
      } catch (error) {
        console.error(`❌ Error in event "${eventName}" from plugin "${pluginName}":`, error);
      }
    }
  }

  /**
   * Execute a command
   */
  async executeCommand(commandName, ...args) {
    const commandData = this.getCommand(commandName);
    if (!commandData) {
      return null;
    }

    try {
      return await commandData.command.execute(...args);
    } catch (error) {
      console.error(`❌ Error executing command "${commandName}":`, error);
      throw error;
    }
  }

  /**
   * Unload a plugin
   */
  async unloadPlugin(pluginName) {
    const plugin = this.plugins.get(pluginName);
    if (!plugin) {
      throw new Error(`Plugin "${pluginName}" not found`);
    }

    try {
      await plugin.unload();

      // Remove commands
      for (const [key, value] of this.commandRegistry.entries()) {
        if (value.pluginName === pluginName) {
          this.commandRegistry.delete(key);
        }
      }

      // Remove events
      for (const [key, handlers] of this.eventRegistry.entries()) {
        this.eventRegistry.set(key, handlers.filter(h => h.pluginName !== pluginName));
      }

      this.plugins.delete(pluginName);
      console.log(`✅ Plugin unloaded: ${pluginName}`);
    } catch (error) {
      throw new Error(`Failed to unload plugin "${pluginName}": ${error.message}`);
    }
  }

  /**
   * Reload a plugin
   */
  async reloadPlugin(pluginName) {
    await this.unloadPlugin(pluginName);
    const filename = `${pluginName}.js`;
    await this.loadPlugin(filename);
  }

  /**
   * Get all loaded plugins
   */
  getAllPlugins() {
    return Array.from(this.plugins.values());
  }

  /**
   * Get plugin info
   */
  getPluginInfo(pluginName) {
    const plugin = this.plugins.get(pluginName);
    if (!plugin) {
      return null;
    }

    return {
      name: plugin.name,
      version: plugin.version,
      description: plugin.description,
      author: plugin.author,
      commands: plugin.commands ? plugin.commands.length : 0,
      events: plugin.events ? Object.keys(plugin.events).length : 0,
      enabled: plugin.enabled,
    };
  }

  /**
   * List all plugins
   */
  listPlugins() {
    const plugins = [];
    for (const [name, plugin] of this.plugins) {
      plugins.push({
        name,
        ...this.getPluginInfo(name),
      });
    }
    return plugins;
  }
}

module.exports = PluginManager;
