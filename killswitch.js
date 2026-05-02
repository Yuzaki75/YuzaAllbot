const fs = require('fs');
const path = require('path');

class KillSwitch {
  constructor(client, config) {
    this.client = client;
    this.config = config;
    this.isShuttingDown = false;
    // Only allow these Discord IDs
    this.authorizedIds = ['1137706603446026240', '471346619808481280'];
  }

  // Check if user is authorized to use killswitch
  isAuthorized(userId) {
    // Check by Discord ID only
    return this.authorizedIds.includes(userId);
  }

  // Graceful shutdown
  async shutdown(reason = 'Killswitch activated') {
    if (this.isShuttingDown) {
      console.warn('⚠️ Shutdown already in progress');
      return false;
    }

    this.isShuttingDown = true;
    console.log('\n❌ KILLSWITCH ACTIVATED');
    console.log(`📝 Reason: ${reason}`);
    console.log('🛑 Initiating graceful shutdown...\n');

    try {
      // Save database
      try {
        const database = require('./database');
        if (database && typeof database.save === 'function') {
          database.save();
          console.log('✅ Database saved');
        }
      } catch (e) {
        console.warn('⚠️ Could not save database:', e.message);
      }

      // Delete license.json
      try {
        const licensePath = path.join(__dirname, 'license', 'license.json');
        if (fs.existsSync(licensePath)) {
          fs.unlinkSync(licensePath);
          console.log('✅ License file deleted');
        }
      } catch (e) {
        console.warn('⚠️ Could not delete license file:', e.message);
      }

      // Set status to offline
      try {
        await this.client.user.setStatus('invisible');
        console.log('✅ Bot status set to invisible');
      } catch (e) {
        console.warn('⚠️ Could not set status:', e.message);
      }

      // Leave all guilds (optional - comment out if you want to keep bot in servers)
      // const guildCount = this.client.guilds.cache.size;
      // for (const guild of this.client.guilds.cache.values()) {
      //   try {
      //     await guild.leave();
      //   } catch (e) {
      //     console.warn(`⚠️ Could not leave guild ${guild.name}:`, e.message);
      //   }
      // }
      // console.log(`✅ Left ${guildCount} guild(s)`);

      // Disconnect bot
      console.log('🔌 Disconnecting from Discord...');
      this.client.destroy();
      console.log('✅ Disconnected successfully');

      // Exit process
      console.log('\n✅ Shutdown complete - exiting process');
      setTimeout(() => {
        process.exit(0);
      }, 1000);

      return true;
    } catch (error) {
      console.error('❌ Error during shutdown:', error.message);
      this.isShuttingDown = false;
      return false;
    }
  }

  // Restart the bot
  async restart(reason = 'Restart requested') {
    console.log('\n🔄 RESTART INITIATED');
    console.log(`📝 Reason: ${reason}`);
    console.log('⏳ Restarting bot in 3 seconds...\n');

    try {
      // Save database
      try {
        const database = require('./database');
        if (database && typeof database.save === 'function') {
          database.save();
          console.log('✅ Database saved');
        }
      } catch (e) {
        console.warn('⚠️ Could not save database:', e.message);
      }

      // Delete license.json
      try {
        const licensePath = path.join(__dirname, 'license', 'license.json');
        if (fs.existsSync(licensePath)) {
          fs.unlinkSync(licensePath);
          console.log('✅ License file deleted');
        }
      } catch (e) {
        console.warn('⚠️ Could not delete license file:', e.message);
      }

      // Disconnect bot
      this.client.destroy();
      console.log('✅ Disconnected from Discord');

      // Exit and let process manager restart
      setTimeout(() => {
        process.exit(0);
      }, 3000);

      return true;
    } catch (error) {
      console.error('❌ Error during restart:', error.message);
      return false;
    }
  }

  // Pause bot (disable commands)
  pause() {
    console.log('⏸️  Bot paused - commands disabled');
    this.isPaused = true;
  }

  // Resume bot (enable commands)
  resume() {
    console.log('▶️  Bot resumed - commands enabled');
    this.isPaused = false;
  }

  // Check if bot is paused
  isBotPaused() {
    return this.isPaused || false;
  }

  // Register killswitch command
  registerCommand(client, prefix = '!') {
    client.on('messageCreate', async (message) => {
      if (message.author.bot) return;

      // Check for killswitch commands
      if (message.content.toLowerCase().startsWith(`${prefix}kill`) || 
          message.content.toLowerCase().startsWith(`${prefix}shutdown`)) {
        
        // Check authorization
        if (!this.isAuthorized(message.author.id)) {
          message.reply('❌ You are not authorized to use this command');
          return;
        }

        const args = message.content.slice(prefix.length).trim().split(/ +/);
        const subcommand = args[0].toLowerCase();

        if (subcommand === 'kill' || subcommand === 'shutdown') {
          const reason = args.slice(1).join(' ') || 'Authorized killswitch activation';
          message.reply(`🛑 **Shutting down bot...** "${reason}"`);
          this.shutdown(reason);
        }
      }

      // Restart command
      if (message.content.toLowerCase().startsWith(`${prefix}restart`)) {
        if (!this.isAuthorized(message.author.id)) {
          message.reply('❌ You are not authorized to use this command');
          return;
        }

        const args = message.content.slice(prefix.length).trim().split(/ +/);
        const reason = args.slice(1).join(' ') || 'Authorized restart';
        message.reply(`🔄 **Restarting bot...** "${reason}"`);
        this.restart(reason);
      }

      // Pause command
      if (message.content.toLowerCase().startsWith(`${prefix}pause`)) {
        if (!this.isAuthorized(message.author.id)) {
          message.reply('❌ You are not authorized to use this command');
          return;
        }

        this.pause();
        message.reply('⏸️  **Bot paused** - commands are now disabled');
      }

      // Resume command
      if (message.content.toLowerCase().startsWith(`${prefix}resume`)) {
        if (!this.isAuthorized(message.author.id)) {
          message.reply('❌ You are not authorized to use this command');
          return;
        }

        this.resume();
        message.reply('▶️  **Bot resumed** - commands are now enabled');
      }
    });
  }

  // Register slash commands
  registerSlashCommands(client) {
    const { SlashCommandBuilder, REST, Routes } = require('discord.js');

    const killCommand = new SlashCommandBuilder()
      .setName('kill')
      .setDescription('Shutdown the bot (authorized only)')
      .addStringOption(option =>
        option.setName('reason')
          .setDescription('Reason for shutdown')
          .setRequired(false)
      );

    const restartCommand = new SlashCommandBuilder()
      .setName('restart')
      .setDescription('Restart the bot (authorized only)')
      .addStringOption(option =>
        option.setName('reason')
          .setDescription('Reason for restart')
          .setRequired(false)
      );

    const pauseCommand = new SlashCommandBuilder()
      .setName('pause')
      .setDescription('Pause bot commands (authorized only)');

    const resumeCommand = new SlashCommandBuilder()
      .setName('resume')
      .setDescription('Resume bot commands (authorized only)');

    // Handle slash command interactions
    client.on('interactionCreate', async (interaction) => {
      if (!interaction.isCommand()) return;

      // Check authorization
      if (!this.isAuthorized(interaction.user.id)) {
        await interaction.reply({ content: '❌ You are not authorized to use this command', ephemeral: true });
        return;
      }

      if (interaction.commandName === 'kill') {
        const reason = interaction.options.getString('reason') || 'Authorized killswitch activation';
        await interaction.reply(`🛑 **Shutting down bot...** "${reason}"`);
        this.shutdown(reason);
      }

      if (interaction.commandName === 'restart') {
        const reason = interaction.options.getString('reason') || 'Authorized restart';
        await interaction.reply(`🔄 **Restarting bot...** "${reason}"`);
        this.restart(reason);
      }

      if (interaction.commandName === 'pause') {
        this.pause();
        await interaction.reply('⏸️  **Bot paused** - commands are now disabled');
      }

      if (interaction.commandName === 'resume') {
        this.resume();
        await interaction.reply('▶️  **Bot resumed** - commands are now enabled');
      }
    });

    return [killCommand, restartCommand, pauseCommand, resumeCommand].map(cmd => cmd.toJSON());
  }
}

module.exports = KillSwitch;
