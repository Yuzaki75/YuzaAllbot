/**
 * Plugin Base Class - All plugins must extend this class
 */
class Plugin {
  /**
   * Initialize plugin
   * @param {Client} client - Discord.js client
   * @param {Object} config - Bot configuration
   */
  constructor(client, config) {
    this.client = client;
    this.config = config;
    this.enabled = true;

    // Override these in your plugin
    this.name = 'Plugin';
    this.version = '1.0.0';
    this.description = 'A basic plugin';
    this.author = 'Unknown';

    // Override these in your plugin
    this.commands = [];
    this.events = {};
  }

  /**
   * Called when plugin is loaded
   * Override this in your plugin to initialize
   */
  async load() {
    console.log(`Loading plugin: ${this.name}`);
  }

  /**
   * Called when plugin is unloaded
   * Override this in your plugin to cleanup
   */
  async unload() {
    console.log(`Unloading plugin: ${this.name}`);
  }

  /**
   * Called when plugin is reloaded
   * Override this in your plugin if needed
   */
  async reload() {
    await this.unload();
    await this.load();
  }

  /**
   * Enable the plugin
   */
  enable() {
    this.enabled = true;
  }

  /**
   * Disable the plugin
   */
  disable() {
    this.enabled = false;
  }

  /**
   * Log message with plugin prefix
   */
  log(message) {
    console.log(`[${this.name}] ${message}`);
  }

  /**
   * Log error with plugin prefix
   */
  error(message) {
    console.error(`[${this.name}] ${message}`);
  }

  /**
   * Log warning with plugin prefix
   */
  warn(message) {
    console.warn(`[${this.name}] ${message}`);
  }
}

module.exports = Plugin;
