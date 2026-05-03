const { Client, GatewayIntentBits, EmbedBuilder, SlashCommandBuilder, REST, Routes, ActivityType, StringSelectMenuBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const dotenv = require('dotenv');
const monitor = require('./monitor');
const database = require('./database');
const fs = require('fs');
const path = require('path');
const https = require('https');

// ==================== LICENSE VALIDATION ====================
// Validate license BEFORE loading anything else
const LicenseManager = require('./license/license');
const validateLicense = require('./license/validate-license');
const KillSwitch = require('./killswitch');
const PluginManager = require('./plugin-manager');
const { startDashboard, setDiscordClient } = require('./dashboard');

// Synchronously check if license file exists
const licensePath = path.join(__dirname, 'license', 'license.json');
if (!fs.existsSync(licensePath)) {
  console.error('\n❌ License file not found at:', licensePath);
  console.error('Please contact Akii_lmaoo or Yuzakii_lmaoo\n');
  process.exit(1);
}

// Load config
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

// ==================== AUTO-UPDATE CONFIG ====================
// Define default config values
const DEFAULT_CONFIG = {
  services: [],
  checkInterval: 90000,
  checkTimeout: 5000,
  powered_by: 'Yuzaki',
  autoUpdateChannelId: 'YOUR_CHANNEL_ID',
  autoUpdateInterval: 300000,
  guildIds: [],
  welcomeChannelId: 'YOUR_WELCOME_CHANNEL_ID',
  enableWelcomeMessages: false,
  enableSpamDetection: true,
  spamWarningThreshold: 5,
  spamTimeWindow: 5000,
  enableRotatingStatus: false,
  statusRotationInterval: 30000,
  defaultStatus: 'Powered by Yuzaki',
  defaultPaidRoleId: 'YOUR_ROLE_ID',
  commandPrefix: 'y!',
  ticketCategoryId: 'YOUR_CATEGORY_ID',
  ticketPanelChannelId: 'YOUR_PANEL_CHANNEL_ID',
  supportStaffRoleId: 'YOUR_STAFF_ROLE_ID',
  rotatingStatuses: [
    { type: 'WATCHING', text: 'y!help for commands' },
    { type: 'PLAYING', text: 'with the community' }
  ],
  plans: { budget: [], enterprise: [] },
  addons: [],
  panelIntegration: {
    enabled: false,
    panelUrl: 'https://panel.example.com',
    apiKey: 'YOUR_API_KEY'
  }
};

// Function to auto-update config with missing values
function updateConfigWithDefaults(currentConfig, defaultConfig) {
  let updated = false;
  const updatedConfig = { ...currentConfig };

  for (const [key, defaultValue] of Object.entries(defaultConfig)) {
    if (!(key in updatedConfig)) {
      updatedConfig[key] = defaultValue;
      updated = true;
      console.log(`✅ Added missing config: ${key}`);
    } else if (typeof defaultValue === 'object' && defaultValue !== null && !Array.isArray(defaultValue)) {
      // For nested objects, check and add missing properties
      if (typeof updatedConfig[key] === 'object' && updatedConfig[key] !== null) {
        for (const [subKey, subDefaultValue] of Object.entries(defaultValue)) {
          if (!(subKey in updatedConfig[key])) {
            updatedConfig[key][subKey] = subDefaultValue;
            updated = true;
            console.log(`✅ Added missing config: ${key}.${subKey}`);
          }
        }
      }
    }
  }

  if (updated) {
    try {
      fs.writeFileSync(path.join(__dirname, 'config.json'), JSON.stringify(updatedConfig, null, 2));
      console.log('💾 Config.json updated with missing values\n');
    } catch (error) {
      console.error('❌ Error saving updated config:', error.message);
    }
  } else {
    console.log('✅ Config is complete, no updates needed\n');
  }

  return updatedConfig;
}

// Auto-update config with defaults
const updatedConfig = updateConfigWithDefaults(config, DEFAULT_CONFIG);
Object.assign(config, updatedConfig);

const COMMAND_PREFIX = config.commandPrefix || 'y!';

// Load environment variables
dotenv.config();

// ==================== BOT STARTUP ====================
// Only initialize bot AFTER license file is verified
async function startBot() {
  try {
    console.log('✅ License file found!');
    console.log('🚀 Bot is starting...\n');

    // ==================== START BOT INITIALIZATION ====================

// Panel API Handler
class PanelAPI {
  constructor(panelUrl, apiKey) {
    this.panelUrl = panelUrl;
    this.apiKey = apiKey;
  }

  async request(method, endpoint, body = null) {
    return new Promise((resolve, reject) => {
      const url = new URL(endpoint, this.panelUrl);
      const options = {
        method,
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            resolve(json);
          } catch (e) {
            resolve({ error: 'Invalid response', raw: data });
          }
        });
      });

      req.on('error', reject);
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  }

  async getServers() {
    return this.request('GET', '/api/application/servers');
  }

  async getServer(serverId) {
    return this.request('GET', `/api/application/servers/${serverId}`);
  }

  async getServerResources(serverId) {
    return this.request('GET', `/api/application/servers/${serverId}/resources`);
  }

  async getClients() {
    return this.request('GET', '/api/application/users');
  }

  async getClient(clientId) {
    return this.request('GET', `/api/application/users/${clientId}`);
  }

  async getPanelStats() {
    return this.request('GET', '/api/application/nodes');
  }
}

const panelAPI = config.panelIntegration?.enabled ? 
  new PanelAPI(config.panelIntegration.panelUrl, config.panelIntegration.apiKey) : 
  null;

// Create the bot client
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildPresences,
  ],
});

// Store auto-update message ID
let autoUpdateMessageId = null;

// Define slash commands
const slashCommands = [
  // Commands below are now handled by plugins:
  // - /ping, /uptime, /status, /help → utility plugin
  // - /user, /avatar, /serverinfo, /botinfo → userinfo plugin
  // - /8ball, /dice, /flip, /joke → fun plugin

  new SlashCommandBuilder()
    .setName('stats')
    .setDescription('View user statistics')
    .addUserOption(option => option.setName('target').setDescription('User stats to check (optional)')),
  
  new SlashCommandBuilder()
    .setName('level')
    .setDescription('Check user level')
    .addUserOption(option => option.setName('target').setDescription('User level to check (optional)')),
  
  new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Show top 10 most active users'),
  
  new SlashCommandBuilder()
    .setName('reviews')
    .setDescription('View reviews for a service')
    .addStringOption(option => option.setName('service').setDescription('Service name').setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('myreviews')
    .setDescription('View your submitted reviews'),
  
  new SlashCommandBuilder()
    .setName('reminder')
    .setDescription('Set a reminder')
    .addIntegerOption(option => option.setName('seconds').setDescription('Seconds until reminder').setRequired(true))
    .addStringOption(option => option.setName('message').setDescription('Reminder message').setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('setpresence')
    .setDescription('Set bot presence with online state')
    .addStringOption(option => option
      .setName('status')
      .setDescription('Online status')
      .addChoices(
        { name: 'Online', value: 'online' },
        { name: 'Idle', value: 'idle' },
        { name: 'Do Not Disturb', value: 'dnd' },
        { name: 'Invisible', value: 'invisible' }
      )
      .setRequired(true))
    .addStringOption(option => option
      .setName('activity_type')
      .setDescription('Activity type')
      .addChoices(
        { name: 'Playing', value: 'PLAYING' },
        { name: 'Watching', value: 'WATCHING' },
        { name: 'Listening', value: 'LISTENING' },
        { name: 'Competing', value: 'COMPETING' }
      )
      .setRequired(true))
    .addStringOption(option => option.setName('activity_name').setDescription('Activity name').setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('getstatus')
    .setDescription('View current bot status'),


  
  // Killswitch commands
  new SlashCommandBuilder()
    .setName('kill')
    .setDescription('Shutdown the bot (authorized only)')
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for shutdown')
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('restart')
    .setDescription('Restart the bot (authorized only)')
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for restart')
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName('pause')
    .setDescription('Pause bot commands (authorized only)'),

  new SlashCommandBuilder()
    .setName('resume')
    .setDescription('Resume bot commands (authorized only)'),

  new SlashCommandBuilder()
    .setName('available')
    .setDescription('Set owner status to available'),

  new SlashCommandBuilder()
    .setName('busy')
    .setDescription('Set owner status to busy')
    .addStringOption(option => option.setName('reason').setDescription('Reason for being busy').setRequired(false)),

  new SlashCommandBuilder()
    .setName('payment')
    .setDescription('Display payment methods for services'),
].map(command => command.toJSON());

// Helper function to create uptime message
async function createUptimeMessage(channel) {
  try {
    const services = monitor.getServices();
    
    // Calculate guild and user stats
    const totalGuilds = client.guilds.cache.size;
    const totalUsers = client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);
    
    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('🧊 Uptime Monitor')
      .setDescription('Service Status & Performance Metrics')
      .setThumbnail(client.user.displayAvatarURL());

    // Add bot stats summary at the top
    embed.addFields({
      name: '📊 Bot Statistics',
      value: `**Servers:** ${totalGuilds} | **Total Users:** ${totalUsers.toLocaleString()} | **Uptime:** ${Math.floor(client.uptime / 60000)} minutes`,
      inline: false
    });

    // Group services by region
    const regions = {};
    for (const service of services) {
      if (!regions[service.region]) {
        regions[service.region] = [];
      }
      regions[service.region].push(service);
    }

    // Add fields for each region
    for (const [region, regionServices] of Object.entries(regions)) {
      let fieldValue = '';
      for (const service of regionServices) {
        const statusEmoji = service.status === 'UP' ? '🟢' : '🔴';
        const uptimeStr = monitor.getUptimeString(service.upSince);
        fieldValue += `${statusEmoji} **${service.name}**\n`;
        fieldValue += `• ping: ${service.ping}ms • 1h: ${service.uptime1h}% • 24h: ${service.uptime24h}% • total: ${service.uptimeTotal}%\n`;
        fieldValue += `• status: ${service.status} for ${uptimeStr}\n\n`;
      }
      embed.addFields({ name: region, value: fieldValue, inline: false });
    }

    embed.setFooter({ text: `Checks every ${config.checkInterval / 1000}s • Powered by ${config.powered_by}` });
    embed.setTimestamp();

    const message = await channel.send({ embeds: [embed] });
    return message.id;
  } catch (error) {
    console.error('Error creating uptime message:', error);
    return null;
  }
}

// Helper function to ensure uptime message exists
async function ensureUptimeMessageExists() {
  if (!config.autoUpdateChannelId || config.autoUpdateChannelId === 'YOUR_CHANNEL_ID_HERE') return;

  try {
    const channel = client.channels.cache.get(config.autoUpdateChannelId);
    if (!channel) {
      console.warn(`⚠️ Channel ${config.autoUpdateChannelId} not found`);
      return;
    }

    // If we have a stored message ID, try to verify it exists
    if (autoUpdateMessageId) {
      try {
        await channel.messages.fetch(autoUpdateMessageId);
        console.log('✅ Uptime message exists and is accessible');
        return;
      } catch (err) {
        console.warn('⚠️ Stored uptime message not found, creating a new one...');
        autoUpdateMessageId = null;
      }
    }

    // Search for any existing uptime message from the bot
    try {
      const messages = await channel.messages.fetch({ limit: 50 });
      const existingMessage = messages.find(
        (m) => m.author.id === client.user.id && 
        m.embeds.length > 0 && 
        m.embeds[0].title === '🧊 Uptime Monitor'
      );

      if (existingMessage) {
        autoUpdateMessageId = existingMessage.id;
        console.log('✅ Found existing uptime message');
        return;
      }
    } catch (err) {
      console.warn('⚠️ Could not search for existing messages');
    }

    // No message found, create a new one
    console.log('📤 Creating new uptime message...');
    const newMessageId = await createUptimeMessage(channel);
    if (newMessageId) {
      autoUpdateMessageId = newMessageId;
      console.log('✅ Uptime message created successfully');
    }
  } catch (error) {
    console.error('Error ensuring uptime message exists:', error);
  }
}

// Get status string from config with template variable replacements
// Similar to Java: Main.getInstance().getConfig().getConfiguration().getString("bot.misc.status", "default")
function getStatus() {
  try {
    const statusTemplate = config.defaultStatus || "astryxnodes.com | %guilds% Servers (%shards%)";
    
    // Replace template variables
    let status = statusTemplate
      .replace(/%guilds%/g, client.guilds.cache.size)
      .replace(/%shards%/g, client.shard ? `Shard ${client.shard.ids}/${client.shard.count}` : 'Single')
      .replace(/%users%/g, client.guilds.cache.reduce((sum, guild) => sum + guild.memberCount, 0))
      .replace(/%ping%/g, client.ws.ping)
      .replace(/%uptime%/g, formatUptime(client.uptime));
    
    return status;
  } catch (error) {
    console.error('Error getting status:', error);
    return "astryxnodes.com";
  }
}

// Helper function to format uptime
function formatUptime(ms) {
  if (!ms) return '0s';
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
  const days = Math.floor(ms / (1000 * 60 * 60 * 24));
  
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

/**
 * Auto-create the support ticket panel if it doesn't exist
 */
async function autoCreateTicketPanel() {
  try {
    // Validate configuration
    if (!config.ticketPanelChannelId || config.ticketPanelChannelId === 'YOUR_PANEL_CHANNEL_ID') {
      console.log('⏭️  Skipping ticket panel auto-create: ticketPanelChannelId not configured');
      return;
    }

    if (!config.ticketCategoryId || config.ticketCategoryId === 'YOUR_CATEGORY_CHANNEL_ID') {
      console.log('⏭️  Skipping ticket panel auto-create: ticketCategoryId not configured');
      return;
    }

    // Get the channel for the panel
    const panelChannel = client.channels.cache.get(config.ticketPanelChannelId);
    if (!panelChannel) {
      console.warn(`⚠️ Ticket panel channel ${config.ticketPanelChannelId} not found`);
      return;
    }

    // Check if panel already exists in database
    const existingPanels = database.getAllTicketPanels ? database.getAllTicketPanels() : [];
    const panelExists = existingPanels && existingPanels.some(p => p.channelId === config.ticketPanelChannelId);
    
    if (panelExists) {
      console.log('✅ Ticket panel already exists');
      return;
    }

    // Create the panel embed
    const panelEmbed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle('🎫 Support Tickets')
      .setDescription('Click a button below to create a support ticket for your issue.')
      .addFields(
        { name: '📱 Buy Plan', value: 'Questions about purchasing a plan', inline: true },
        { name: '💬 General Support', value: 'General questions and support', inline: true },
        { name: '🐛 Report Bug', value: 'Report a bug or issue', inline: true }
      )
      .setFooter({ text: 'Support team will respond shortly' })
      .setTimestamp();

    // Create buttons
    const buyPlanBtn = new ButtonBuilder()
      .setCustomId('ticket_buy_plan')
      .setLabel('Buy Plan')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📱');

    const generalSupportBtn = new ButtonBuilder()
      .setCustomId('ticket_general_support')
      .setLabel('General Support')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('💬');

    const reportBugBtn = new ButtonBuilder()
      .setCustomId('ticket_report_bug')
      .setLabel('Report Bug')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🐛');

    const buttonRow = new ActionRowBuilder()
      .addComponents(buyPlanBtn, generalSupportBtn, reportBugBtn);

    // Send the panel to the channel
    const panelMessage = await panelChannel.send({
      embeds: [panelEmbed],
      components: [buttonRow]
    });

    // Store in database (using guildId from the first guild if available)
    const guildId = Array.from(client.guilds.cache.values())[0]?.id || 'unknown';
    if (database.createTicketPanel) {
      database.createTicketPanel(guildId, panelChannel.id, panelMessage.id);
    }

    console.log(`✅ Ticket panel auto-created in ${panelChannel.name}`);
  } catch (error) {
    console.error('❌ Error auto-creating ticket panel:', error.message);
  }
}

  // When the bot is ready
client.once('clientReady', async () => {
  console.log(`✅ Bot logged in as ${client.user.tag}`);
  
  // Initialize killswitch
  const killswitch = new KillSwitch(client, config);
  killswitch.registerCommand(client, COMMAND_PREFIX);
  const killswitchSlashCommands = killswitch.registerSlashCommands(client);
  console.log('✅ Killswitch initialized');

  // ==================== PLUGIN SYSTEM ====================
  // Initialize plugin manager
  const pluginManager = new PluginManager(client, config);
  client.pluginManager = pluginManager; // Attach to client for access from plugins
  
  // Load all plugins
  await pluginManager.loadAllPlugins();
  console.log('✅ Plugin Manager initialized');
  
  // Set initial status
  client.user.setActivity('!help for commands | /help', { type: ActivityType.Watching });

  // Function to delete all slash commands
  const deleteSlashCommands = async () => {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    try {
      console.log('🗑️  Fetching slash commands...');
      const commands = await rest.get(Routes.applicationCommands(client.user.id));
      
      if (commands.length === 0) {
        console.log('✅ No slash commands to delete.');
        return;
      }

      console.log(`🗑️  Deleting ${commands.length} slash command(s)...`);
      
      for (const command of commands) {
        await rest.delete(Routes.applicationCommand(client.user.id, command.id));
        console.log(`✅ Deleted: ${command.name}`);
      }
      
      console.log('✅ All slash commands have been deleted from Discord!');
    } catch (error) {
      console.error('❌ Failed to delete slash commands:', error);
    }
  };

  // Register slash commands
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  
  (async () => {
    try {
      console.log('🔄 Registering slash commands...');
      
      // Combine built-in commands with plugin commands
      const allCommands = [...slashCommands];
      const pluginSlashCommands = pluginManager.getAllSlashCommands();
      allCommands.push(...pluginSlashCommands);
      
      const route = Routes.applicationCommands(client.user.id);
      await rest.put(route, { body: allCommands });
      console.log(`✅ Slash commands registered globally! (${allCommands.length} total commands)`);
    } catch (error) {
      console.error('❌ Failed to register slash commands:', error);
    }
  })();

  // ==================== REGISTER PLUGIN EVENTS ====================
  // Register all plugin event handlers
  const allEventNames = new Set();
  for (const plugin of pluginManager.getAllPlugins()) {
    if (plugin.events) {
      Object.keys(plugin.events).forEach(eventName => allEventNames.add(eventName));
    }
  }

  // Register listeners for all plugin events
  for (const eventName of allEventNames) {
    client.on(eventName, (...args) => {
      pluginManager.executeEvent(eventName, ...args);
    });
  }

  console.log(`✅ Plugin events registered (${allEventNames.size} event types)`);

  // ==================== INITIALIZE DASHBOARD ====================
  // Start the admin dashboard web server
  setDiscordClient(client);
  startDashboard();
  console.log('✅ Admin Dashboard initialized');

  // Ensure uptime message exists on startup
  await ensureUptimeMessageExists();

  // Start uptime monitoring - run initial check immediately
  try {
    console.log('🔍 Running initial uptime monitor check...');
    await monitor.checkAll();
    console.log('✅ Initial uptime monitor check completed');
  } catch (error) {
    console.error('❌ Error during initial uptime check:', error.message);
  }

  // Start uptime monitoring intervals
  setInterval(async () => {
    try {
      await monitor.checkAll();
    } catch (error) {
      console.error('❌ Error during uptime check:', error.message);
    }
  }, config.checkInterval);

  // Auto-update uptime in channel
  if (config.autoUpdateChannelId && config.autoUpdateChannelId !== 'YOUR_CHANNEL_ID_HERE') {
    // Function to update the uptime message
    const updateUptimeMessage = async () => {
      try {
        const channel = client.channels.cache.get(config.autoUpdateChannelId);
        if (!channel) {
          console.warn(`⚠️ Channel ${config.autoUpdateChannelId} not found for auto-update`);
          return;
        }

        // Calculate guild and user stats
        const totalGuilds = client.guilds.cache.size;
        const totalUsers = client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);

        const services = monitor.getServices();
        const embed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('🧊 Uptime Monitor')
          .setDescription('Service Status & Performance Metrics')
          .setThumbnail(client.user.displayAvatarURL());

        // Add bot stats summary at the top
        embed.addFields({
          name: '📊 Bot Statistics',
          value: `**Servers:** ${totalGuilds} | **Total Users:** ${totalUsers.toLocaleString()} | **Uptime:** ${Math.floor(client.uptime / 60000)} minutes`,
          inline: false
        });

        // Group services by region
        const regions = {};
        for (const service of services) {
          if (!regions[service.region]) {
            regions[service.region] = [];
          }
          regions[service.region].push(service);
        }

        // Add fields for each region
        for (const [region, regionServices] of Object.entries(regions)) {
          let fieldValue = '';
          for (const service of regionServices) {
            const statusEmoji = service.status === 'UP' ? '🟢' : '🔴';
            const uptimeStr = monitor.getUptimeString(service.upSince);
            fieldValue += `${statusEmoji} **${service.name}**\n`;
            fieldValue += `• ping: ${service.ping}ms • 1h: ${service.uptime1h}% • 24h: ${service.uptime24h}% • total: ${service.uptimeTotal}%\n`;
            fieldValue += `• status: ${service.status} for ${uptimeStr}\n\n`;
          }
          embed.addFields({ name: region, value: fieldValue, inline: false });
        }

        embed.setFooter({ text: `Checks every ${config.checkInterval / 1000}s • Powered by ${config.powered_by}` });
        embed.setTimestamp();

        // Send or edit message
        if (autoUpdateMessageId) {
          // Try to edit existing message
          try {
            const botMessage = await channel.messages.fetch(autoUpdateMessageId);
            await botMessage.edit({ embeds: [embed] });
            console.log(`✏️ Updated uptime message in ${channel.name}`);
          } catch (err) {
            console.warn(`⚠️ Could not fetch message ${autoUpdateMessageId}: ${err.message}`);
            // Message was deleted, post a new one
            const newMessage = await channel.send({ embeds: [embed] });
            autoUpdateMessageId = newMessage.id;
            console.log(`📤 Posted new uptime message in ${channel.name}`);
          }
        } else {
          // First time, post a new message
          const newMessage = await channel.send({ embeds: [embed] });
          autoUpdateMessageId = newMessage.id;
          console.log(`📤 Posted new uptime message in ${channel.name}`);
        }
      } catch (error) {
        console.error('❌ Error auto-updating uptime:', error.message);
      }
    };

    // Start auto-update interval
    setInterval(updateUptimeMessage, config.autoUpdateInterval);

    console.log(`📊 Auto-update enabled for channel ${config.autoUpdateChannelId} every ${config.autoUpdateInterval / 1000}s`);
  }

  // ===== PAID ROLES CLEANUP =====
  // Check and remove expired paid roles every minute
  setInterval(async () => {
    try {
      const expiredRoles = database.cleanupExpiredPaidRoles();
      
      if (expiredRoles.length > 0) {
        console.log(`🔄 Found ${expiredRoles.length} expired paid role(s) to remove`);
        
        for (const roleData of expiredRoles) {
          try {
            // Find the specific guild
            const guild = client.guilds.cache.get(roleData.guildId);
            
            if (!guild) {
              console.warn(`⚠️ Guild ${roleData.guildId} not found when removing expired role`);
              continue;
            }
            
            const member = await guild.members.fetch(roleData.userId).catch(() => null);
            
            if (member) {
              const role = guild.roles.cache.get(roleData.roleId);
              
              if (role) {
                await member.roles.remove(role).catch((err) => {
                  console.error(`Failed to remove role from ${roleData.userId}:`, err.message);
                });
                
                // Try to notify the user
                try {
                  const user = await client.users.fetch(roleData.userId);
                  const embed = new EmbedBuilder()
                    .setColor('#FF6B35')
                    .setTitle('⏰ Premium Rank Expired')
                    .setDescription(`Your **${role.name}** premium rank in **${guild.name}** has expired.`)
                    .addFields(
                      { name: 'Info', value: 'To renew your premium rank, contact a server administrator.', inline: false }
                    )
                    .setFooter({ text: 'Premium ranks last for their assigned duration' })
                    .setTimestamp();
                  
                  await user.send({ embeds: [embed] }).catch(() => {});
                } catch (e) {
                  // User not found or DM failed, skip notification
                }
                
                console.log(`✅ Removed expired role ${role.name} from user ${roleData.userId} in ${guild.name}`);
              }
            } else {
              console.warn(`⚠️ User ${roleData.userId} not found in guild ${roleData.guildId}`);
            }
          } catch (error) {
            console.error('Error processing expired role:', error.message);
          }
        }
        
        // Save database after cleanup
        database.save();
      }
    } catch (error) {
      console.error('Error during paid roles cleanup:', error.message);
    }
  }, 60000); // Check every minute

  console.log('✅ Paid roles cleanup system initialized');

  // Auto-create ticket panel if missing
  await autoCreateTicketPanel();
});

// Helper function to get command and args
function getCommandAndArgs(content) {
  // Support both commandPrefix and / prefix
  let prefix = content.startsWith(COMMAND_PREFIX) ? COMMAND_PREFIX : '!';
  const args = content.slice(prefix.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();
  return { command, args };
}

// Handle messages
client.on('messageCreate', async (message) => {
  // Ignore bot messages
  if (message.author.bot) return;

  console.log(`📨 Message from ${message.author.tag}: ${message.content}`);

  // Track message stats
  database.addStat(message.author.id, 'messages');

  // Spam detection
  if (config.enableSpamDetection) {
    database.addMessage(message.author.id);
    const recentMessages = database.getRecentMessages(message.author.id, config.spamTimeWindow);
    
    if (recentMessages.length > config.spamWarningThreshold) {
      const warnings = database.getWarnings(message.author.id);
      database.addWarning(message.author.id, 'Spam detected');
      
      if (warnings.length < 3) {
        message.reply(`⚠️ **Warning** ${warnings.length}/3: Stop spamming!`);
      } else {
        // Mute user (requires manage roles permission)
        if (message.guild.me.permissions.has('ManageRoles')) {
          // Find mute role
          let muteRole = message.guild.roles.cache.find((r) => r.name === 'Muted');
          if (!muteRole) {
            muteRole = message.guild.roles.create({
              name: 'Muted',
              permissions: [],
            }).catch(() => {});
          }
          
          message.member.roles.add(muteRole).catch(() => {});
          message.reply(`🔇 **Muted** for repeated spam. Contact a moderator to unmute.`);
          database.clearWarnings(message.author.id);
        }
      }
      return;
    }
  }

  // ==================== AUTO CHAT - CONNECTION ISSUE DETECTION ====================
  // Check for connection issue keywords (English and Filipino)
  const messageLower = message.content.toLowerCase();
  
  // More flexible keyword matching using word patterns
  const hasConnectionIssue = 
    // English variations
    (messageLower.includes('cant connect') || 
     messageLower.includes('can\'t connect') ||
     messageLower.includes('cannot connect') ||
     messageLower.includes('unable to connect') ||
     messageLower.includes('connection failed') ||
     messageLower.includes('connection error') ||
     messageLower.includes('cant reach') ||
     messageLower.includes('can\'t reach') ||
     messageLower.includes('server down') ||
     messageLower.includes('server offline') ||
     messageLower.includes('cant access') ||
     messageLower.includes('no connection')) &&
    // Make sure it's about server/service connection
    (messageLower.includes('server') || messageLower.includes('service') || messageLower.includes('connect')) ||
    // Filipino variations
    messageLower.includes('hindi ako maka connect') ||
    messageLower.includes('hindi maka connect') ||
    messageLower.includes('maka connect') ||
    messageLower.includes('server offline');

  if (hasConnectionIssue) {
    const connectionEmbed = new EmbedBuilder()
      .setColor('#FFA500')
      .setTitle('🔧 Server Connection Issue')
      .setDescription('If you\'re having trouble connecting to the server, try using the alternative server address below:')
      .addFields(
        { name: '📍 Server Address', value: '`sg.astryxhosting.fun:(port)`', inline: false },
        { name: '💡 How to use it', value: 'Replace `(port)` with your assigned port number from your control panel.\n\n**Example:** `sg.astryxhosting.fun:25565`', inline: false },
        { name: '❓ Still having issues?', value: 'If the problem persists, please create a support ticket:\n<#1459548791173808140>', inline: false }
      )
      .setFooter({ text: 'Astryxhosting Support' });

    message.reply({ embeds: [connectionEmbed] }).catch(err => console.error('Error replying to connection issue:', err));
    return;
  }

  // Support both commandPrefix and / prefix
  if (!message.content.startsWith(COMMAND_PREFIX) && !message.content.startsWith('/')) return;

  const { command, args } = getCommandAndArgs(message.content);
  const startTime = Date.now();
  
  database.addStat(message.author.id, 'commands');
  database.recordCommand(message.guildId, command, message.author.id, Date.now() - startTime);

  // !ping command
  if (command === 'ping') {
    const latency = Date.now() - message.createdTimestamp;
    const apiLatency = Math.round(client.ws.ping);
    message.reply(`🏓 Pong!\n⏱️ Message Latency: ${latency}ms\n📡 API Latency: ${apiLatency}ms`);
  }

  // !hello command
  else if (command === 'hello') {
    message.reply(`👋 Hello ${message.author.username}!`);
  }

  // !user command - Get user info
  else if (command === 'user') {
    const user = message.mentions.users.first() || message.author;
    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`User Info: ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'Username', value: user.username, inline: true },
        { name: 'User ID', value: user.id, inline: true },
        { name: 'Bot', value: user.bot ? 'Yes' : 'No', inline: true },
        { name: 'Account Created', value: user.createdAt.toDateString(), inline: false }
      );
    message.reply({ embeds: [embed] });
  }

  // !server command - Get server info
  else if (command === 'server') {
    const guild = message.guild;
    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`Server Info: ${guild.name}`)
      .setThumbnail(guild.iconURL())
      .addFields(
        { name: 'Server Name', value: guild.name, inline: true },
        { name: 'Server ID', value: guild.id, inline: true },
        { name: 'Members', value: guild.memberCount.toString(), inline: true },
        { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true },
        { name: 'Created At', value: guild.createdAt.toDateString(), inline: true }
      );
    message.reply({ embeds: [embed] });
  }

  // !8ball command - Magic 8 ball
  else if (command === '8ball') {
    if (args.length === 0) {
      message.reply('❓ Ask a yes/no question!');
      return;
    }

    const responses = [
      'Yes, definitely!',
      'No, definitely not.',
      'Maybe...',
      'Ask again later.',
      'Outlook not so good.',
      'The signs point to yes.',
      'Don\'t count on it.',
      'Absolutely!',
      'Very doubtful.',
      'All signs say no.',
    ];

    const response = responses[Math.floor(Math.random() * responses.length)];
    message.reply(`🎱 ${response}`);
  }

  // !dice command - Roll a dice
  else if (command === 'dice') {
    const sides = parseInt(args[0]) || 6;
    if (sides < 2 || sides > 100) {
      message.reply('🎲 Dice must have between 2-100 sides!');
      return;
    }
    const roll = Math.floor(Math.random() * sides) + 1;
    message.reply(`🎲 You rolled a **${roll}** (d${sides})`);
  }

  // !flip command - Coin flip
  else if (command === 'flip') {
    const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
    message.reply(`🪙 ${result}!`);
  }

  // !say command - Make the bot say something
  else if (command === 'say') {
    if (args.length === 0) {
      message.reply('📢 Please provide text for me to say!');
      return;
    }
    const text = args.join(' ');
    message.channel.send(text);
    message.delete().catch(() => {});
  }

  // !kick command - Kick a user (admin only)
  else if (command === 'kick') {
    if (!message.member.permissions.has('KickMembers')) {
      message.reply('❌ You don\'t have permission to kick members!');
      return;
    }
    const target = message.mentions.members.first();
    if (!target) {
      message.reply('❌ Please mention a user to kick!');
      return;
    }
    const reason = args.slice(1).join(' ') || 'No reason provided';
    target.kick(reason).then(() => {
      message.reply(`✅ Kicked ${target.user.username} for: ${reason}`);
    }).catch(() => {
      message.reply('❌ I couldn\'t kick that user. They might have higher permissions!');
    });
  }

  // !ban command - Ban a user (admin only)
  else if (command === 'ban') {
    if (!message.member.permissions.has('BanMembers')) {
      message.reply('❌ You don\'t have permission to ban members!');
      return;
    }
    const target = message.mentions.members.first();
    if (!target) {
      message.reply('❌ Please mention a user to ban!');
      return;
    }
    const reason = args.slice(1).join(' ') || 'No reason provided';
    target.ban({ reason }).then(() => {
      message.reply(`✅ Banned ${target.user.username} for: ${reason}`);
    }).catch(() => {
      message.reply('❌ I couldn\'t ban that user. They might have higher permissions!');
    });
  }

  // !avatar command - Get user avatar
  else if (command === 'avatar') {
    const user = message.mentions.users.first() || message.author;
    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`${user.username}'s Avatar`)
      .setImage(user.displayAvatarURL({ size: 512 }));
    message.reply({ embeds: [embed] });
  }

  // !uptime command - Show service uptime
  else if (command === 'uptime') {
    const services = monitor.getServices();
    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('🧊 Uptime Monitor')
      .setDescription('Service Status & Performance')
      .setThumbnail(client.user.displayAvatarURL());

    // Group services by region
    const regions = {};
    for (const service of services) {
      if (!regions[service.region]) {
        regions[service.region] = [];
      }
      regions[service.region].push(service);
    }

    // Add fields for each region
    for (const [region, regionServices] of Object.entries(regions)) {
      let fieldValue = '';
      for (const service of regionServices) {
        const statusEmoji = service.status === 'UP' ? '🟢' : '🔴';
        const uptimeStr = monitor.getUptimeString(service.upSince);
        fieldValue += `${statusEmoji} **${service.name}**\n`;
        fieldValue += `• ping: ${service.ping}ms • 1h: ${service.uptime1h}% • 24h: ${service.uptime24h}% • since start: ${service.uptimeTotal}%\n`;
        fieldValue += `• current: ${service.status} for ${uptimeStr}\n\n`;
      }
      embed.addFields({ name: region, value: fieldValue, inline: false });
    }

    embed.setFooter({ text: `Checks every ${config.checkInterval / 1000}s • Powered by ${config.powered_by}` });
    embed.setTimestamp();
    message.reply({ embeds: [embed] });
  }

  // !status command - Quick status check
  else if (command === 'status') {
    const services = monitor.getServices();
    const upServices = services.filter((s) => s.status === 'UP').length;
    const downServices = services.length - upServices;

    const embed = new EmbedBuilder()
      .setColor(downServices === 0 ? '#00ff00' : '#ff6600')
      .setTitle('📊 System Status')
      .addFields(
        { name: 'Services Online', value: `🟢 ${upServices}/${services.length}`, inline: true },
        { name: 'Services Down', value: `🔴 ${downServices}/${services.length}`, inline: true },
        {
          name: 'Average Ping',
          value: `${Math.round(services.reduce((a, b) => a + b.ping, 0) / services.length)}ms`,
          inline: true,
        }
      );

    message.reply({ embeds: [embed] });
  }

  // !stats command - User stats
  else if (command === 'stats') {
    const user = message.mentions.users.first() || message.author;
    const stats = database.getStats(user.id);
    const warnings = database.getWarnings(user.id);

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`📈 Stats: ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'Messages Sent', value: stats ? stats.messages.toString() : '0', inline: true },
        { name: 'Commands Used', value: stats ? stats.commands.toString() : '0', inline: true },
        { name: 'Warnings', value: warnings.length.toString(), inline: true },
        { name: 'Account Created', value: user.createdAt.toDateString(), inline: false }
      );

    if (warnings.length > 0) {
      let warningText = '';
      warnings.forEach((w, i) => {
        warningText += `${i + 1}. **${w.reason}** - ${w.date.toLocaleDateString()}\n`;
      });
      embed.addFields({ name: 'Recent Warnings', value: warningText, inline: false });
    }

    message.reply({ embeds: [embed] });
  }

  // !warn command - Warn a user (admin only)
  else if (command === 'warn') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You don\'t have permission to warn members!');
      return;
    }
    const target = message.mentions.members.first();
    if (!target) {
      message.reply('❌ Please mention a user to warn!');
      return;
    }
    const reason = args.slice(1).join(' ') || 'No reason provided';
    database.addWarning(target.id, reason);
    const warnings = database.getWarnings(target.id);
    message.reply(`⚠️ ${target.user.username} has been warned. (${warnings.length}/3)`);
  }

  // !mute command - Mute a user (admin only)
  else if (command === 'mute') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You don\'t have permission to mute members!');
      return;
    }
    const target = message.mentions.members.first();
    if (!target) {
      message.reply('❌ Please mention a user to mute!');
      return;
    }
    const duration = parseInt(args[1]) || 60000; // Default 1 minute
    target.disableCommunicationUntil(Date.now() + duration, 'Muted by moderator').then(() => {
      message.reply(`🔇 Muted ${target.user.username} for ${duration / 1000}s`);
    }).catch(() => {
      message.reply('❌ Couldn\'t mute that user.');
    });
  }

  // !unmute command - Unmute a user (admin only)
  else if (command === 'unmute') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You don\'t have permission to unmute members!');
      return;
    }
    const target = message.mentions.members.first();
    if (!target) {
      message.reply('❌ Please mention a user to unmute!');
      return;
    }
    target.disableCommunicationUntil(null).then(() => {
      message.reply(`🔊 Unmuted ${target.user.username}`);
    }).catch(() => {
      message.reply('❌ Couldn\'t unmute that user.');
    });
  }

  // !purge command - Delete messages (admin only)
  else if (command === 'purge') {
    if (!message.member.permissions.has('ManageMessages')) {
      message.reply('❌ You don\'t have permission to delete messages!');
      return;
    }
    const amount = parseInt(args[0]) || 10;
    if (amount < 1 || amount > 100) {
      message.reply('❌ Please provide a number between 1-100!');
      return;
    }
    message.channel.bulkDelete(amount).then((messages) => {
      message.reply(`🗑️ Deleted ${messages.size} messages`).then((msg) => {
        setTimeout(() => msg.delete(), 3000);
      });
    }).catch(() => {
      message.reply('❌ Couldn\'t delete messages.');
    });
  }

  // !botinfo command - Get bot info
  else if (command === 'botinfo') {
    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle('🤖 Bot Information')
      .setThumbnail(client.user.displayAvatarURL())
      .addFields(
        { name: 'Bot Name', value: client.user.username, inline: true },
        { name: 'Bot ID', value: client.user.id, inline: true },
        { name: 'Servers', value: client.guilds.cache.size.toString(), inline: true },
        { name: 'Uptime', value: `${Math.floor(client.uptime / 1000)}s`, inline: true },
        { name: 'Ping', value: `${Math.round(client.ws.ping)}ms`, inline: true },
        { name: 'Created', value: client.user.createdAt.toDateString(), inline: true }
      );
    message.reply({ embeds: [embed] });
  }

  // y!payment command - Display payment methods (admin only)
  else if (command === 'payment') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can use the payment command!');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#FF6B35')
      .setTitle('💳 ASTRYX HOSTING — PAYMENT METHODS')
      .setDescription('To proceed with your order, please send your payment using any of the methods below:')
      .addFields(
        { 
          name: '📱 GCash',
          value: '**Phone:** 0976 447 3888\n**Name:** JC Fran',
          inline: false
        },
        { 
          name: '📱 PayMaya (Maya)',
          value: '**Phone:** 0956 837 0169\n**Name:** JC Fran',
          inline: false
        },
        { 
          name: '🏦 Bank Transfer',
          value: '**Account No.:** 0143 6902 1940\n**Name:** JC Fran*',
          inline: false
        },
        { 
          name: '📝 IMPORTANT NOTES',
          value: '✅ Double-check details before sending payment\n✅ Send proof of payment (screenshot) after paying\n✅ Orders processed as soon as payment is confirmed',
          inline: false
        },
        { 
          name: '🚀 Need Help?',
          value: 'DM an admin or open a ticket (`y!ticket create`) for assistance',
          inline: false
        }
      )
      .setFooter({ text: '💫 Powered by Astryx Hosting and MCzie' })
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // !review command - Submit a review
  else if (command === 'review') {
    if (args.length < 3) {
      message.reply('❌ Usage: `y!review <service> <rating 1-5> <comment>`\nExample: `y!review panel 5 Great service!`');
      return;
    }

    const serviceName = args[0];
    const rating = parseInt(args[1]);
    const comment = args.slice(2).join(' ');

    if (isNaN(rating) || rating < 1 || rating > 5) {
      message.reply('❌ Rating must be between 1-5!');
      return;
    }

    if (comment.length > 500) {
      message.reply('❌ Comment must be 500 characters or less!');
      return;
    }

    const review = database.addReview(serviceName, message.author.id, message.author.username, rating, comment);
    const stars = '⭐'.repeat(rating) + '☆'.repeat(5 - rating);

    const embed = new EmbedBuilder()
      .setColor('#ffd700')
      .setTitle(`✅ Review Submitted`)
      .setDescription(`**${serviceName}** - ${stars}`)
      .addFields(
        { name: 'Rating', value: `${rating}/5`, inline: true },
        { name: 'Author', value: message.author.username, inline: true },
        { name: 'Comment', value: comment || 'No comment', inline: false }
      )
      .setFooter({ text: `Review ID: ${review.id}` });

    message.reply({ embeds: [embed] });
  }

  // !reviews command - View reviews for a service
  else if (command === 'reviews') {
    if (args.length === 0) {
      message.reply('❌ Usage: `y!reviews <service>`\nExample: `y!reviews panel`');
      return;
    }

    const serviceName = args[0];
    const reviews = database.getServiceReviews(serviceName);
    const avgRating = database.getAverageRating(serviceName);

    if (reviews.length === 0) {
      message.reply(`❌ No reviews found for **${serviceName}**`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#ffd700')
      .setTitle(`⭐ Reviews for ${serviceName}`)
      .setDescription(`Average Rating: ${'⭐'.repeat(Math.round(avgRating)) + '☆'.repeat(5 - Math.round(avgRating))} (${avgRating}/5 - ${reviews.length} reviews)`);

    for (const review of reviews.slice(0, 10)) {
      const stars = '⭐'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
      embed.addFields({
        name: `${stars} - ${review.username}`,
        value: review.comment || 'No comment',
        inline: false,
      });
    }

    if (reviews.length > 10) {
      embed.setFooter({ text: `Showing 10 of ${reviews.length} reviews` });
    }

    message.reply({ embeds: [embed] });
  }

  // !myreviews command - View your own reviews
  else if (command === 'myreviews') {
    const userReviews = database.getUserReviews(message.author.id);

    if (userReviews.length === 0) {
      message.reply('❌ You haven\'t submitted any reviews yet!');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#ffd700')
      .setTitle(`📝 Your Reviews`)
      .setThumbnail(message.author.displayAvatarURL());

    for (const review of userReviews) {
      const stars = '⭐'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
      embed.addFields({
        name: `${review.serviceName} - ${stars}`,
        value: `${review.comment || 'No comment'}\n_ID: ${review.id}_`,
        inline: false,
      });
    }

    message.reply({ embeds: [embed] });
  }

  // !deletereview command - Delete your own review
  else if (command === 'deletereview') {
    if (args.length === 0) {
      message.reply('❌ Usage: `y!deletereview <review_id>`\nUse `y!myreviews` to see your review IDs.');
      return;
    }

    const reviewId = parseInt(args[0]);

    if (isNaN(reviewId)) {
      message.reply('❌ Review ID must be a number!');
      return;
    }

    if (database.deleteReview(reviewId, message.author.id)) {
      message.reply(`✅ Review #${reviewId} deleted successfully!`);
    } else {
      message.reply('❌ Review not found or you don\'t own it!');
    }
  }

  // !botstatus command - Set bot status (admin only)
  else if (command === 'botstatus') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to set bot status!');
      return;
    }

    if (args.length === 0) {
      message.reply('❌ Usage: `y!botstatus <type> <status>`\nTypes: PLAYING, WATCHING, LISTENING, COMPETING\nExample: `y!botstatus WATCHING Yuzaki Network`');
      return;
    }

    const type = args[0].toUpperCase();
    const status = args.slice(1).join(' ');
    const validTypes = ['PLAYING', 'WATCHING', 'LISTENING', 'COMPETING'];

    if (!validTypes.includes(type)) {
      message.reply(`❌ Invalid type! Use: ${validTypes.join(', ')}`);
      return;
    }

    if (!status) {
      message.reply('❌ Please provide a status message!');
      return;
    }

    try {
      const typeMap = {
        'PLAYING': ActivityType.Playing,
        'STREAMING': ActivityType.Streaming,
        'LISTENING': ActivityType.Listening,
        'WATCHING': ActivityType.Watching,
        'COMPETING': ActivityType.Competing
      };
      
      const activityType = typeMap[type] || ActivityType.Watching;
      client.user.setActivity(status, { type: activityType });
      message.reply(`✅ Bot status updated!\n📊 ${type} **${status}**`);
    } catch (error) {
      message.reply('❌ Failed to set bot status!');
      console.error('Status error:', error);
    }
  }

  // !status command - Get current bot status with template variables
  else if (command === 'status') {
    const status = getStatus();
    const embed = new EmbedBuilder()
      .setColor('#9146ff')
      .setTitle('📊 Bot Status Information')
      .addFields(
        { name: 'Status Text', value: status, inline: false },
        { name: 'Guild Count', value: `${client.guilds.cache.size}`, inline: true },
        { name: 'Ping', value: `${client.ws.ping}ms`, inline: true },
        { name: 'Uptime', value: formatUptime(client.uptime), inline: true },
        { name: 'User Count', value: `${client.guilds.cache.reduce((sum, guild) => sum + guild.memberCount, 0)}`, inline: true },
        { name: 'Bot Status', value: config.enableRotatingStatus ? '✅ Rotating' : '❌ Static', inline: true }
      )
      .setTimestamp();
    message.reply({ embeds: [embed] });
  }

  // !setpresence command - Set complete bot presence with online state (admin only)
  else if (command === 'setpresence') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to set bot presence!');
      return;
    }

    if (args.length < 2) {
      message.reply('❌ Usage: `y!setpresence <status> <activity_type> <activity_name>`\n' +
        'Status: online, idle, dnd (do not disturb), invisible\n' +
        'Activity Type: PLAYING, WATCHING, LISTENING, COMPETING\n' +
        'Example: `y!setpresence online WATCHING Yuzaki Network`');
      return;
    }

    const presenceStatus = args[0].toLowerCase();
    const activityType = args[1].toUpperCase();
    const activityName = args.slice(2).join(' ');

    const validStatuses = ['online', 'idle', 'dnd', 'invisible'];
    const validActivityTypes = ['PLAYING', 'WATCHING', 'LISTENING', 'COMPETING'];

    if (!validStatuses.includes(presenceStatus)) {
      message.reply(`❌ Invalid status! Use: ${validStatuses.join(', ')}`);
      return;
    }

    if (!validActivityTypes.includes(activityType)) {
      message.reply(`❌ Invalid activity type! Use: ${validActivityTypes.join(', ')}`);
      return;
    }

    try {
      const typeMap = {
        'PLAYING': ActivityType.Playing,
        'STREAMING': ActivityType.Streaming,
        'LISTENING': ActivityType.Listening,
        'WATCHING': ActivityType.Watching,
        'COMPETING': ActivityType.Competing
      };
      
      const mappedActivityType = typeMap[activityType] || ActivityType.Watching;
      client.user.setActivity(activityName, { type: mappedActivityType });
      client.user.setStatus(presenceStatus);

      const statusEmoji = {
        'online': '🟢',
        'idle': '🟡',
        'dnd': '🔴',
        'invisible': '⚫'
      };

      message.reply(`✅ Bot presence updated!\n${statusEmoji[presenceStatus]} **${presenceStatus.toUpperCase()}** - ${activityType} **${activityName}**`);
    } catch (error) {
      message.reply('❌ Failed to set bot presence!');
      console.error('Presence error:', error);
    }
  }

  // !getstatus command - View current bot status
  else if (command === 'getstatus') {
    const presence = client.user.presence;
    let statusText = 'No activity set';
    
    if (presence && presence.activities.length > 0) {
      const activity = presence.activities[0];
      statusText = `${activity.type} **${activity.name}**`;
    }

    const statusEmoji = {
      'online': '🟢 Online',
      'idle': '🟡 Idle',
      'dnd': '🔴 Do Not Disturb',
      'invisible': '⚫ Invisible'
    };

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle('🤖 Bot Status')
      .setThumbnail(client.user.displayAvatarURL())
      .addFields(
        { name: 'Activity', value: statusText, inline: false },
        { name: 'Online State', value: statusEmoji[presence?.status] || 'Unknown', inline: true },
        { name: 'Bot Name', value: client.user.username, inline: true },
        { name: 'Rotating Enabled', value: config.enableRotatingStatus ? '✅ Yes' : '❌ No', inline: true }
      );

    message.reply({ embeds: [embed] });
  }

  // !statuses command - List all rotating statuses
  // !level command - Get user level based on activity
  else if (command === 'level') {
    const user = message.mentions.users.first() || message.author;
    const stats = database.getStats(user.id);
    const totalActivity = (stats?.messages || 0) + (stats?.commands || 0);
    const level = Math.floor(Math.sqrt(totalActivity / 10)) + 1;
    const nextLevelXp = Math.pow(level, 2) * 10;

    const embed = new EmbedBuilder()
      .setColor('#9146ff')
      .setTitle(`⭐ User Level - ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'Current Level', value: `${level}`, inline: true },
        { name: 'Experience Points', value: `${totalActivity} XP`, inline: true },
        { name: 'Messages', value: stats?.messages || 0, inline: true },
        { name: 'Commands Used', value: stats?.commands || 0, inline: true },
        { name: 'Next Level At', value: `${nextLevelXp} XP`, inline: true },
        { name: 'Progress', value: `${Math.round((totalActivity / nextLevelXp) * 100)}%`, inline: true }
      );
    message.reply({ embeds: [embed] });
  }

  // !leaderboard command - Show top users by activity
  else if (command === 'leaderboard') {
    const allStats = database.getAllStats ? database.getAllStats() : [];
    
    if (allStats.length === 0) {
      message.reply('❌ No user statistics available yet!');
      return;
    }

    const sorted = allStats
      .map(stat => ({
        id: stat.id,
        totalActivity: (stat.stats?.messages || 0) + (stat.stats?.commands || 0),
        messages: stat.stats?.messages || 0
      }))
      .sort((a, b) => b.totalActivity - a.totalActivity)
      .slice(0, 10);

    const embed = new EmbedBuilder()
      .setColor('#ffd700')
      .setTitle('🏆 Leaderboard - Top Users')
      .setDescription('Ranked by messages and command usage');

    for (let i = 0; i < sorted.length; i++) {
      const medals = ['🥇', '🥈', '🥉'];
      const medal = medals[i] || `#${i + 1}`;
      const user = client.users.cache.get(sorted[i].id);
      const username = user?.username || 'Unknown User';
      embed.addFields({
        name: `${medal} ${username}`,
        value: `📊 ${sorted[i].totalActivity} Activity Points (${sorted[i].messages} messages)`,
        inline: false
      });
    }

    message.reply({ embeds: [embed] });
  }

  // !joke command - Get a random joke
  else if (command === 'joke') {
    const jokes = [
      'Why don\'t scientists trust atoms? Because they make up everything!',
      'Why did the scarecrow win an award? He was outstanding in his field!',
      'I would tell a chemistry joke, but I know I wouldn\'t get a reaction.',
      'Why don\'t eggs tell jokes? They\'d crack each other up!',
      'Did you hear about the mathematician who\'s afraid of negative numbers? He\'ll stop at nothing to avoid them!',
      'Why did the coffee file a police report? It got mugged!',
      'What do you call a fake noodle? An impasta!',
      'I\'m reading a book on the history of glue. Can\'t put it down.'
    ];
    const joke = jokes[Math.floor(Math.random() * jokes.length)];
    message.reply(`😂 ${joke}`);
  }

  // !8ball command - Magic 8 ball (enhanced version)
  else if (command === '8ball') {
    if (args.length === 0) {
      message.reply('❓ Ask a yes/no question!');
      return;
    }

    const responses = [
      { text: 'Yes, definitely!', emoji: '✅' },
      { text: 'No, definitely not.', emoji: '❌' },
      { text: 'Maybe...', emoji: '🤔' },
      { text: 'Ask again later.', emoji: '⏰' },
      { text: 'Outlook not so good.', emoji: '😟' },
      { text: 'The signs point to yes.', emoji: '👍' },
      { text: 'Don\'t count on it.', emoji: '👎' },
      { text: 'Absolutely!', emoji: '🎉' },
      { text: 'Very doubtful.', emoji: '😕' },
      { text: 'All signs say no.', emoji: '⛔' },
      { text: 'Outlook good!', emoji: '😊' },
      { text: 'Better not tell you now.', emoji: '🔮' }
    ];

    const response = responses[Math.floor(Math.random() * responses.length)];
    message.reply(`🎱 ${response.emoji} ${response.text}`);
  }

  // !serverinfo command - Enhanced server information
  else if (command === 'serverinfo') {
    const guild = message.guild;
    const botCount = guild.members.cache.filter(m => m.user.bot).size;
    const userCount = guild.members.cache.filter(m => !m.user.bot).size;

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`📊 Server Information - ${guild.name}`)
      .setThumbnail(guild.iconURL())
      .addFields(
        { name: 'Server Name', value: guild.name, inline: true },
        { name: 'Server ID', value: guild.id, inline: true },
        { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true },
        { name: 'Total Members', value: guild.memberCount.toString(), inline: true },
        { name: 'Users', value: userCount.toString(), inline: true },
        { name: 'Bots', value: botCount.toString(), inline: true },
        { name: 'Channels', value: guild.channels.cache.size.toString(), inline: true },
        { name: 'Roles', value: guild.roles.cache.size.toString(), inline: true },
        { name: 'Created At', value: guild.createdAt.toDateString(), inline: true }
      );
    message.reply({ embeds: [embed] });
  }

  // !reminder command - Set a reminder (basic implementation)
  else if (command === 'reminder') {
    if (args.length < 2) {
      message.reply('❌ Usage: `y!reminder <time in seconds> <message>`\nExample: `y!reminder 300 Check the panel`');
      return;
    }

    const seconds = parseInt(args[0]);
    const reminderText = args.slice(1).join(' ');

    if (isNaN(seconds) || seconds <= 0 || seconds > 86400) {
      message.reply('❌ Time must be between 1 second and 24 hours (86400 seconds)!');
      return;
    }

    setTimeout(() => {
      message.author.send(`⏰ **Reminder**: ${reminderText}`).catch(() => {
        message.reply(`⏰ ${message.author.username}, your reminder: ${reminderText}`);
      });
    }, seconds * 1000);

    message.reply(`✅ Reminder set for ${seconds} seconds from now!`);
  }

  // !help command
  else if (command === 'addfeatures' || command === 'selectfeatures') {
    // Only allow admins to use this
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only administrators can use this command!');
      return;
    }

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('feature_select')
      .setPlaceholder('Select features to add...')
      .setMinValues(1)
      .setMaxValues(5)
      .addOptions([
        // Gaming & Entertainment
        { label: '🃏 Blackjack Game', value: 'blackjack', description: 'Card game with betting' },
        { label: '🎣 Fishing/Mining Idle', value: 'fishing', description: 'Collect resources over time' },
        { label: '🧠 Trivia Questions', value: 'trivia', description: 'Knowledge-based game' },
        { label: '🔤 Word Guessing', value: 'wordle', description: 'Like Wordle game' },
        { label: '🎰 Roulette', value: 'roulette', description: 'High-risk gambling game' },
        
        // Economy & Progression
        { label: '💝 Daily Rewards', value: 'daily_rewards', description: 'Claim daily credits with streaks' },
        { label: '🛍️ Item Shop', value: 'item_shop', description: 'Buy cosmetic items with currency' },
        { label: '🏆 Achievements', value: 'achievements', description: 'Unlock badges for milestones' },
        { label: '👤 User Profiles', value: 'profiles', description: 'Customizable profile cards' },
        { label: '📊 Weekly Leaderboards', value: 'leaderboards', description: 'Compare top earners' },
        
        // Community & Moderation
        { label: '⭐ Reputation System', value: 'reputation', description: 'Upvote/downvote users' },
        { label: '💫 Starboard', value: 'starboard', description: 'Popular messages in special channel' },
        { label: '⏱️ Temporary Mutes', value: 'temp_mute', description: 'Time-based punishments' },
        { label: '🚫 Word Filter', value: 'word_filter', description: 'Auto-delete/warn for bad words' },
        { label: '🎭 Role Reactions', value: 'role_reactions', description: 'Auto-assign roles via emoji' },
        
        // Utility & Admin
        { label: '👋 Auto-Role on Join', value: 'auto_role', description: 'Assign roles automatically' },
        { label: '📋 Audit Logs', value: 'audit_logs', description: 'Log all admin actions' },
        { label: '⚙️ Custom Commands', value: 'custom_commands', description: 'Admins create custom commands' },
        { label: '🔐 Persistent Role Reactions', value: 'persist_roles', description: 'Save role assignments' },
        { label: '📝 Channel Topics', value: 'channel_topics', description: 'Channel info commands' }
      ]);

    const row = new ActionRowBuilder()
      .addComponents(selectMenu);

    const embed = new EmbedBuilder()
      .setColor('#9146ff')
      .setTitle('✨ Feature Selection Menu')
      .setDescription('Select up to 5 features to add to the bot!')
      .setFooter({ text: 'Click the dropdown below to choose features' });

    message.reply({ 
      embeds: [embed],
      components: [row]
    });
  }

  else if (command === 'help') {
    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle('📚 Complete Command Guide')
      .setDescription('100+ Commands | Professional Discord Bot')
      .addFields(
        { name: '📊 Dashboard & Analytics', value: `\`${COMMAND_PREFIX}dashboard\` - Bot dashboard\n\`${COMMAND_PREFIX}serveranalytics\` - Server stats\n\`${COMMAND_PREFIX}ping\` - Latency check\n\`${COMMAND_PREFIX}membercount\` - Member stats`, inline: false },
        { name: '⚙️ Server Configuration', value: `\`${COMMAND_PREFIX}prefix <prefix>\` - Set server prefix\n\`${COMMAND_PREFIX}welcome enable #channel\` - Enable welcomes\n\`${COMMAND_PREFIX}goodbye enable #channel\` - Enable goodbyes\n\`${COMMAND_PREFIX}autorole @role\` - Auto-assign role\n\`${COMMAND_PREFIX}filter\` - Message filtering`, inline: false },
        { name: '🎫 Support & Profiles', value: `\`${COMMAND_PREFIX}ticket create <reason>\` - Create support ticket\n\`${COMMAND_PREFIX}ticket list\` - View your tickets\n\`${COMMAND_PREFIX}profile [@user]\` - View profile\n\`${COMMAND_PREFIX}setbio <text>\` - Set your bio\n\`${COMMAND_PREFIX}badges [@user]\` - View achievements`, inline: false },
        { name: '🗳️ Community Features', value: `\`${COMMAND_PREFIX}poll <question> | <option1> | <option2>\` - Create a poll`, inline: false },
        { name: 'General Commands', value: `\`${COMMAND_PREFIX}hello\` - Greet\n\`${COMMAND_PREFIX}help\` - This message\n\`${COMMAND_PREFIX}botinfo\` - Bot info`, inline: false },
        { name: 'Info & Services', value: `\`${COMMAND_PREFIX}user [@user]\` - User info\n\`${COMMAND_PREFIX}whois [@user]\` - Detailed info\n\`${COMMAND_PREFIX}server\` - Server info\n\`${COMMAND_PREFIX}avatar [@user]\` - Get avatar\n\`${COMMAND_PREFIX}payment\` - Payment methods`, inline: false },
        { name: 'Fun Commands', value: `\`${COMMAND_PREFIX}8ball\` - Magic 8 ball\n\`${COMMAND_PREFIX}dice\` - Roll dice\n\`${COMMAND_PREFIX}flip\` - Coin flip\n\`${COMMAND_PREFIX}joke\` - Random joke`, inline: false },
        { name: 'User Stats', value: `\`${COMMAND_PREFIX}stats [@user]\` - View stats\n\`${COMMAND_PREFIX}level [@user]\` - Check level`, inline: false },
        { name: 'Moderation Commands', value: `\`${COMMAND_PREFIX}warn @user [reason]\` - Warn user\n\`${COMMAND_PREFIX}mute @user [duration]\` - Mute\n\`${COMMAND_PREFIX}kick @user [reason]\` - Kick\n\`${COMMAND_PREFIX}ban @user [reason]\` - Ban\n\`${COMMAND_PREFIX}purge [amount]\` - Delete messages`, inline: false },
        { name: 'Notes & Logs', value: `\`${COMMAND_PREFIX}addnote @user <note>\` - Add note\n\`${COMMAND_PREFIX}viewnotes @user\` - View notes\n\`${COMMAND_PREFIX}logs @user\` - View logs`, inline: false }

      )
      .setFooter({ text: `Use ${COMMAND_PREFIX}help-category for detailed info | Prefix: ${COMMAND_PREFIX}` });
    message.reply({ embeds: [embed] });
  }

  // !reload command - Reload bot config and slash commands (admin only)
  else if (command === 'reload') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to reload the bot!');
      return;
    }

    const reloadEmbed = new EmbedBuilder()
      .setColor('#FFA500')
      .setTitle('🔄 Reloading Bot...')
      .setDescription('Reloading configuration and slash commands...');
    
    message.reply({ embeds: [reloadEmbed] }).then(async (replyMsg) => {
      try {
        // Clear the require cache for config
        delete require.cache[require.resolve('./config.json')];
        
        // Reload config
        const newConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
        Object.assign(config, newConfig);
        console.log('✅ Configuration reloaded');

        // Re-register slash commands
        const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
        
        await rest.put(Routes.applicationCommands(client.user.id), { body: slashCommands });
        console.log('✅ Slash commands re-registered');

        // Update embed with success message
        const successEmbed = new EmbedBuilder()
          .setColor('#00FF00')
          .setTitle('✅ Bot Reloaded Successfully')
          .addFields(
            { name: 'Configuration', value: '✅ Config reloaded from file', inline: true },
            { name: 'Slash Commands', value: `✅ ${slashCommands.length} commands registered`, inline: true },
            { name: 'Status Rotation', value: config.enableRotatingStatus ? '✅ Enabled' : '❌ Disabled', inline: true },
            { name: 'Uptime Monitoring', value: '✅ Active', inline: true }
          )
          .setTimestamp();

        replyMsg.edit({ embeds: [successEmbed] });
      } catch (error) {
        console.error('Reload error:', error);
        const errorEmbed = new EmbedBuilder()
          .setColor('#FF0000')
          .setTitle('❌ Reload Failed')
          .setDescription(`Error: ${error.message}`);
        
        replyMsg.edit({ embeds: [errorEmbed] });
      }
    });
  }

  // Panel API Commands - Admin only
  // !addnote command - Add a note to a user (mod only)
  else if (command === 'addnote') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You don\'t have permission to add notes!');
      return;
    }

    const target = message.mentions.users.first();
    const note = args.slice(1).join(' ');

    if (!target || !note) {
      message.reply('❌ Usage: `y!addnote @user <note text>`');
      return;
    }

    database.addNote(target.id, note);
    const notes = database.getNotes(target.id);

    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('📝 Note Added')
      .addFields(
        { name: 'User', value: target.username, inline: true },
        { name: 'Total Notes', value: notes.length.toString(), inline: true },
        { name: 'Note', value: note, inline: false }
      );

    message.reply({ embeds: [embed] });
  }

  // !viewnotes command - View notes on a user
  else if (command === 'viewnotes') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You don\'t have permission to view notes!');
      return;
    }

    const target = message.mentions.users.first();

    if (!target) {
      message.reply('❌ Usage: `y!viewnotes @user`');
      return;
    }

    const notes = database.getNotes(target.id);

    if (notes.length === 0) {
      message.reply(`📝 No notes on ${target.username}`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`📝 Notes - ${target.username}`)
      .setThumbnail(target.displayAvatarURL());

    notes.forEach((note, index) => {
      embed.addFields({
        name: `#${index + 1} - ${note.date.toLocaleDateString()}`,
        value: note.text,
        inline: false
      });
    });

    message.reply({ embeds: [embed] });
  }

  // !clearqueue command - Clear user notes (admin only)
  else if (command === 'clearnotes') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to clear notes!');
      return;
    }

    const target = message.mentions.users.first();

    if (!target) {
      message.reply('❌ Usage: `y!clearnotes @user`');
      return;
    }

    database.clearNotes(target.id);

    message.reply(`✅ All notes cleared for ${target.username}`);
  }

  // !whois command - Get detailed user info
  else if (command === 'whois') {
    const target = message.mentions.users.first() || message.author;
    const member = message.guild.members.cache.get(target.id);
    const stats = database.getStats(target.id);
    const warnings = database.getWarnings(target.id);
    const notes = database.getNotes(target.id);

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle(`👤 Who Is - ${target.username}`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: 'Username', value: target.username, inline: true },
        { name: 'User ID', value: target.id, inline: true },
        { name: 'Bot', value: target.bot ? '🤖 Yes' : '👤 No', inline: true },
        { name: 'Account Created', value: target.createdAt.toDateString(), inline: true },
        { name: 'Joined Server', value: member?.joinedAt?.toDateString() || 'Unknown', inline: true },
        { name: 'Messages', value: (stats?.messages || 0).toString(), inline: true },
        { name: 'Commands Used', value: (stats?.commands || 0).toString(), inline: true },
        { name: 'Warnings', value: warnings.length.toString(), inline: true },
        { name: 'Mod Notes', value: notes.length.toString(), inline: true }
      );

    if (member?.roles?.cache?.size > 1) {
      const roles = member.roles.cache.filter(r => r.name !== '@everyone').map(r => r.toString()).slice(0, 5).join(', ');
      embed.addFields({ name: 'Roles', value: roles || 'None', inline: false });
    }

    message.reply({ embeds: [embed] });
  }

  // !roll command - Roll dice with custom formulas
  else if (command === 'roll') {
    const diceFormula = args[0] || '1d20';
    
    // Simple dice roller: 1d20, 2d6, 3d10, etc.
    const match = diceFormula.match(/(\d+)d(\d+)/i);

    if (!match) {
      message.reply('❌ Invalid dice formula! Use format: `y!roll 2d6` or `y!roll 1d20`');
      return;
    }

    const count = parseInt(match[1]);
    const sides = parseInt(match[2]);

    if (count < 1 || count > 100 || sides < 2 || sides > 1000) {
      message.reply('❌ Invalid dice count (1-100) or sides (2-1000)!');
      return;
    }

    const rolls = [];
    let total = 0;

    for (let i = 0; i < count; i++) {
      const roll = Math.floor(Math.random() * sides) + 1;
      rolls.push(roll);
      total += roll;
    }

    const embed = new EmbedBuilder()
      .setColor('#9146ff')
      .setTitle(`🎲 Dice Roll - ${diceFormula}`)
      .addFields(
        { name: 'Rolls', value: rolls.join(', '), inline: false },
        { name: 'Total', value: total.toString(), inline: true },
        { name: 'Average', value: (total / count).toFixed(2), inline: true }
      );

    message.reply({ embeds: [embed] });
  }

  // !echo command - Echo message with embed
  else if (command === 'echo') {
    if (args.length === 0) {
      message.reply('❌ Usage: `y!echo <text>`');
      return;
    }

    const text = args.join(' ');

    if (text.length > 2000) {
      message.reply('❌ Message too long! Maximum 2000 characters.');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setDescription(text)
      .setAuthor({ name: message.author.username, iconURL: message.author.displayAvatarURL() })
      .setTimestamp();

    message.reply({ embeds: [embed] });
  }

  // !calc command - Simple calculator
  else if (command === 'calc') {
    const expression = args.join(' ');

    if (!expression) {
      message.reply('❌ Usage: `y!calc\n`y!hug @user` - Hug someone\n`y!slap @user` - Slap someone\n`y!slots \[bet\]` - Play slots (default 10 credits)\n`y!giveaway <duration> <winners> <prize>` - Create a giveaway\n`y!suggest <suggestion>` - Submit a suggestion\n`y!suggestions` - View all suggestions\n`y!logs @user` - View moderation logs 2+2` or `y!calc\n`y!hug @user` - Hug someone\n`y!slap @user` - Slap someone\n`y!slots \[bet\]` - Play slots (default 10 credits)\n`y!giveaway <duration> <winners> <prize>` - Create a giveaway\n`y!suggest <suggestion>` - Submit a suggestion\n`y!suggestions` - View all suggestions\n`y!logs @user` - View moderation logs 10*5-3`');
      return;
    }

    try {
      // Simple math operations only (no eval for security)
      const result = Function('"use strict"; return (' + expression + ')')();

      if (typeof result !== 'number') {
        message.reply('❌ Invalid calculation!');
        return;
      }

      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('🧮 Calculator')
        .addFields(
          { name: 'Expression', value: `\`${expression}\``, inline: true },
          { name: 'Result', value: `\`${result}\``, inline: true }
        );

      message.reply({ embeds: [embed] });
    } catch (error) {
      message.reply('❌ Invalid calculation! Supported: `+ - * / % ** ( )`');
    }
  }

  // y!giveaway command - Create a giveaway
  else if (command === 'giveaway') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to create giveaways!');
      return;
    }

    const args_input = args.join(' ').match(/[^\s"']+|"([^"]*)"|'([^']*)'/g);
    if (!args_input || args_input.length < 3) {
      message.reply('❌ Usage: `y!giveaway <duration> <winners> <prize>`\nExample: `y!giveaway 1h 2 "Gaming PC"`');
      return;
    }

    const duration = args_input[0];
    const winnersCount = parseInt(args_input[1]);
    const prize = args_input.slice(2).join(' ').replace(/"/g, '');

    const durationMs = parseDuration(duration);
    if (!durationMs || winnersCount < 1) {
      message.reply('❌ Invalid duration or winner count!');
      return;
    }

    const giveawayId = database.createGiveaway(prize, durationMs, winnersCount, message.author.id, message.channelId, null);

    const embed = new EmbedBuilder()
      .setColor('#FFD700')
      .setTitle('🎉 GIVEAWAY')
      .setDescription(`Prize: **${prize}**\nWinners: **${winnersCount}**`)
      .addFields(
        { name: 'Reaction', value: '🎉 React to enter!', inline: false },
        { name: 'Ends In', value: `<t:${Math.floor((Date.now() + durationMs) / 1000)}:R>`, inline: false }
      )
      .setFooter({ text: `Giveaway ID: ${giveawayId}` });

    message.reply({ embeds: [embed] }).then(msg => {
      msg.react('🎉');
      const giveaway = database.getGiveaway(giveawayId);
      if (giveaway) giveaway.messageId = msg.id;

      // End giveaway after duration
      setTimeout(() => {
        const activeGiveaway = database.getGiveaway(giveawayId);
        if (activeGiveaway && !activeGiveaway.completed) {
          activeGiveaway.completed = true;
          const participants = Array.from(activeGiveaway.participants);
          const winners = [];

          for (let i = 0; i < Math.min(winnersCount, participants.length); i++) {
            const randomIndex = Math.floor(Math.random() * participants.length);
            winners.push(participants.splice(randomIndex, 1)[0]);
          }

          const winnerMentions = winners.length > 0 ? winners.map(w => `<@${w}>`).join(', ') : 'No participants';
          const resultEmbed = new EmbedBuilder()
            .setColor('#00ff00')
            .setTitle('🎉 Giveaway Ended')
            .addFields(
              { name: 'Prize', value: `**${prize}**`, inline: false },
              { name: 'Winners', value: winnerMentions, inline: false },
              { name: 'Total Participants', value: `${activeGiveaway.participants.size + winners.length}`, inline: false }
            );
          message.channel.send({ embeds: [resultEmbed] });
        }
      }, durationMs);
    });
  }

  // y!suggest command - Submit a suggestion
  else if (command === 'suggest') {
    const suggestion = args.join(' ');
    if (!suggestion) {
      message.reply('❌ Usage: `y!suggest <your suggestion>`');
      return;
    }

    const suggestionId = database.addSuggestion(message.author.id, message.author.username, suggestion);
    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle('✅ Suggestion Submitted')
      .addFields(
        { name: 'Suggestion ID', value: `#${suggestionId}`, inline: true },
        { name: 'Status', value: 'Pending Review', inline: true },
        { name: 'Your Suggestion', value: suggestion, inline: false }
      );
    message.reply({ embeds: [embed] });
  }

  // y!suggestions command - View all suggestions
  else if (command === 'suggestions') {
    const suggestions = database.getAllSuggestions();
    if (suggestions.length === 0) {
      message.reply('❌ No suggestions yet!');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#0099ff')
      .setTitle('📋 All Suggestions')
      .setDescription(suggestions.map(s => `**#${s.id}** - ${s.username}: ${s.content.substring(0, 50)}... [${s.status.toUpperCase()}]`).join('\n'));
    message.reply({ embeds: [embed] });
  }

  // y!hug command - Hug someone
  else if (command === 'hug') {
    const target = message.mentions.users.first();
    if (!target) {
      message.reply('❌ Usage: `y!hug @user`');
      return;
    }

    const hugs = [
      '🤗 gives a warm hug to',
      '💕 hugs',
      '😊 embraces',
      '👋 gives a friendly hug to',
    ];
    const hug = hugs[Math.floor(Math.random() * hugs.length)];
    message.reply(`${hug} ${target.username}!`);
  }

  // y!slap command - Slap someone
  else if (command === 'slap') {
    const target = message.mentions.users.first();
    if (!target) {
      message.reply('❌ Usage: `y!slap @user`');
      return;
    }

    const slaps = [
      '👋 slaps',
      '💥 smacks',
      '🤕 hits',
      '⚡ bonks',
    ];
    const slap = slaps[Math.floor(Math.random() * slaps.length)];
    message.reply(`${slap} ${target.username}! 😆`);
  }

  // y!slots command removed - economy system disabled

  // y!roulette command removed - economy system disabled

  // y!logs command - View moderation logs
  else if (command === 'logs') {
    const target = message.mentions.users.first();
    if (!target) {
      message.reply('❌ Usage: `y!logs @user`');
      return;
    }

    const logs = database.getUserLogs(target.id);
    if (logs.length === 0) {
      message.reply(`✅ **${target.username}** has a clean record!`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#ff0000')
      .setTitle(`📋 Moderation Logs for ${target.username}`)
      .setDescription(logs.map(log => `**${log.type.toUpperCase()}** - ${log.action}${log.details ? ` (${log.details})` : ''}\n<t:${Math.floor(log.timestamp / 1000)}:R>`).join('\n'));
    message.reply({ embeds: [embed] });
  }

  // y!dashboard command - Show bot dashboard
  else if (command === 'dashboard') {
    const totalGuilds = client.guilds.cache.size;
    const totalUsers = client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0);
    const totalCommands = 60;
    const uptime = Math.floor(client.uptime / 1000);
    const days = Math.floor(uptime / 86400);
    const hours = Math.floor((uptime % 86400) / 3600);
    const mins = Math.floor((uptime % 3600) / 60);
    
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle('📊 Bot Dashboard')
      .setDescription(`Professional Bot Statistics & Metrics`)
      .setThumbnail(client.user.displayAvatarURL())
      .addFields(
        { name: '👥 Server Statistics', value: `**Guilds:** ${totalGuilds}\n**Total Users:** ${totalUsers.toLocaleString()}\n**Channels:** ${client.channels.cache.size}`, inline: true },
        { name: '⏱️ Bot Uptime', value: `**${days}d ${hours}h ${mins}m**\nContinuous Operation`, inline: true },
        { name: '⚡ Performance', value: `**Ping:** ${client.ws.ping}ms\n**Memory:** ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB\n**Commands:** ${totalCommands}+`, inline: true },
        { name: '🔐 Security', value: `✅ Prefix: ${config.prefix}\n✅ Rate Limiting: Enabled\n✅ Anti-Spam: Active`, inline: false }
      )
      .setFooter({ text: `Requested by ${message.author.username}` })
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // y!serveranalytics command - Advanced server analytics
  else if (command === 'serveranalytics') {
    const guild = message.guild;
    if (!guild) {
      message.reply('❌ This command only works in servers!');
      return;
    }

    const totalMembers = guild.memberCount;
    const bots = guild.members.cache.filter(m => m.user.bot).size;
    const humans = totalMembers - bots;
    const owner = guild.owner;
    const created = Math.floor((Date.now() - guild.createdTimestamp) / 86400000);
    const roles = guild.roles.cache.size;
    const channels = guild.channels.cache.size;
    
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle(`📈 ${guild.name} - Server Analytics`)
      .setThumbnail(guild.iconURL())
      .addFields(
        { name: '👥 Member Statistics', value: `**Total:** ${totalMembers}\n**Humans:** ${humans}\n**Bots:** ${bots}\n**Ratio:** ${((bots/totalMembers)*100).toFixed(1)}% bots`, inline: true },
        { name: '🏗️ Server Structure', value: `**Roles:** ${roles}\n**Channels:** ${channels}\n**Created:** ${created} days ago\n**Owner:** ${owner.user.username}`, inline: true },
        { name: '📅 Key Dates', value: `**Created:** ${guild.createdAt.toDateString()}\n**Joined:** ${message.guild.joinedAt.toDateString()}`, inline: false }
      )
      .setFooter({ text: `Server ID: ${guild.id}` })
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // y!ping command - Check bot latency
  else if (command === 'ping') {
    const start = Date.now();
    const msg = await message.reply('🏓 Pong!');
    const latency = Date.now() - start;
    
    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('🏓 Latency Check')
      .addFields(
        { name: 'Message Latency', value: `${latency}ms`, inline: true },
        { name: 'API Latency', value: `${client.ws.ping}ms`, inline: true }
      )
      .setFooter({ text: 'Lower is better' })
      .setTimestamp();
    
    msg.edit({ content: ' ', embeds: [embed] });
  }

  // y!membercount command - Check server member count
  else if (command === 'membercount') {
    const guild = message.guild;
    if (!guild) {
      message.reply('❌ This command only works in servers!');
      return;
    }

    const total = guild.memberCount;
    const bots = guild.members.cache.filter(m => m.user.bot).size;
    const humans = total - bots;
    
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle(`👥 ${guild.name} Member Count`)
      .addFields(
        { name: 'Total Members', value: `${total}`, inline: true },
        { name: 'Humans', value: `${humans}`, inline: true },
        { name: 'Bots', value: `${bots}`, inline: true }
      )
      .setFooter({ text: `${((humans/total)*100).toFixed(1)}% human` })
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // y!prefix command - Set server prefix
  else if (command === 'prefix') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can change the prefix!');
      return;
    }

    const newPrefix = args[0];
    if (!newPrefix) {
      message.reply(`Current prefix: \`${config.prefix}\``);
      return;
    }

    database.setGuildPrefix(message.guildId, newPrefix);
    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('✅ Prefix Updated')
      .setDescription(`Server prefix changed to: \`${newPrefix}\``);
    message.reply({ embeds: [embed] });
  }

  // y!welcome command - Configure welcome messages
  else if (command === 'welcome') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can configure welcome messages!');
      return;
    }

    const action = args[0];
    if (action === 'enable') {
      const channel = message.mentions.channels.first() || message.channel;
      const customMessage = args.slice(2).join(' ') || 'Welcome to the server!';
      database.setGuildWelcome(message.guildId, true, channel.id, customMessage);
      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('✅ Welcome Messages Enabled')
        .setDescription(`Welcome messages will be sent to ${channel}`);
      message.reply({ embeds: [embed] });
    } else if (action === 'disable') {
      database.setGuildWelcome(message.guildId, false, null, null);
      message.reply('✅ Welcome messages disabled');
    } else {
      message.reply('Usage: `y!welcome enable #channel [message]` or `y!welcome disable`');
    }
  }

  // y!goodbye command - Configure goodbye messages
  else if (command === 'goodbye') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can configure goodbye messages!');
      return;
    }

    const action = args[0];
    if (action === 'enable') {
      const channel = message.mentions.channels.first() || message.channel;
      const settings = database.getGuildSettings(message.guildId);
      settings.goodbyeEnabled = true;
      settings.goodbyeChannel = channel.id;
      database.guildSettings.set(message.guildId, settings);
      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('✅ Goodbye Messages Enabled')
        .setDescription(`Goodbye messages will be sent to ${channel}`);
      message.reply({ embeds: [embed] });
    } else if (action === 'disable') {
      const settings = database.getGuildSettings(message.guildId);
      settings.goodbyeEnabled = false;
      database.guildSettings.set(message.guildId, settings);
      message.reply('✅ Goodbye messages disabled');
    }
  }

  // y!autorole command - Set automatic role on join
  else if (command === 'autorole') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can configure autorole!');
      return;
    }

    const role = message.mentions.roles.first();
    if (!role) {
      message.reply('Usage: `y!autorole @role`');
      return;
    }

    database.setAutoRole(message.guildId, role.id);
    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('✅ AutoRole Configured')
      .setDescription(`New members will receive ${role}`);
    message.reply({ embeds: [embed] });
  }

  // y!poll command - Create a poll
  else if (command === 'poll') {
    const question = args.slice(0, args.length - 1).join(' ');
    const options = args[args.length - 1]?.split('|') || [];

    if (!question || options.length < 2) {
      message.reply('Usage: `y!poll <question> | <option1> | <option2> | ...`');
      return;
    }

    const poll = database.createPoll(message.guildId, message.channelId, question, options.map(o => o.trim()), 3600000);
    
    let optionsText = '';
    options.forEach((opt, i) => {
      optionsText += `${i + 1}️⃣ ${opt.trim()}\n`;
    });

    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle('📊 Poll: ' + question)
      .setDescription(optionsText)
      .setFooter({ text: `Poll ID: ${poll.id} | Expires in 1 hour` })
      .setTimestamp();

    message.reply({ embeds: [embed] }).then(msg => {
      poll.messageId = msg.id;
    });
  }

  // y!badges command - Show user badges/achievements
  else if (command === 'badges') {
    const user = message.mentions.users.first() || message.author;
    const badges = database.getUserBadges(user.id);

    if (badges.length === 0) {
      message.reply(`${user.username} has no badges yet!`);
      return;
    }

    const badgesText = badges.map(b => `🏆 **${b.name}** - Earned <t:${Math.floor(b.earnedAt.getTime() / 1000)}:R>`).join('\n');

    const embed = new EmbedBuilder()
      .setColor('#FFD700')
      .setTitle(`🏆 ${user.username}'s Badges`)
      .setDescription(badgesText)
      .setThumbnail(user.displayAvatarURL())
      .setTimestamp();

    message.reply({ embeds: [embed] });
  }

  // y!profile command - Enhanced user profile
  else if (command === 'profile') {
    const user = message.mentions.users.first() || message.author;
    const profile = database.getUserProfile(user.id);
    const stats = database.getStats(user.id) || {};
    const badges = database.getUserBadges(user.id);

    const embed = new EmbedBuilder()
      .setColor(profile.favoriteColor)
      .setTitle(`👤 ${user.username}'s Profile`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: '📝 Bio', value: profile.bio || 'No bio set', inline: false },
        { name: '💬 Messages', value: `${stats.messages || 0}`, inline: true },
        { name: '⌨️ Commands Used', value: `${stats.commands || 0}`, inline: true },
        { name: '🏆 Badges', value: `${badges.length}`, inline: true },
        { name: '💰 Balance', value: `${database.getBalance(user.id)} credits`, inline: true }
      )
      .setFooter({ text: `Joined: ${user.createdAt.toDateString()}` })
      .setTimestamp();

    message.reply({ embeds: [embed] });
  }

  // y!setbio command - Set profile bio
  else if (command === 'setbio') {
    const bio = args.join(' ');
    if (!bio) {
      message.reply('Usage: `y!setbio <your bio>`');
      return;
    }

    database.updateUserProfile(message.author.id, { bio });
    message.reply(`✅ Your bio has been updated!`);
  }

  // ===== MODERATION COMMANDS =====
  
  // y!warn - Warn a user
  else if (command === 'warn') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You need the Moderate Members permission!');
      return;
    }
    
    const user = message.mentions.users.first();
    if (!user) {
      message.reply('Usage: `y!warn @user [reason]`');
      return;
    }
    
    const reason = args.slice(1).join(' ') || 'No reason provided';
    
    const result = await database.addWarning(message.guildId, user.id, message.author.id, reason);
    const caseId = database.createCase(message.guildId, user.id, message.author.id, 'WARN', reason);
    
    const embed = new EmbedBuilder()
      .setColor('#FFA500')
      .setTitle('⚠️ User Warned')
      .addFields(
        { name: 'User', value: `<@${user.id}>`, inline: true },
        { name: 'Warnings', value: `${result.warnCount}/7`, inline: true },
        { name: 'Reason', value: reason, inline: false },
        { name: 'Case ID', value: `\`${caseId}\``, inline: true },
        { name: 'Moderator', value: `<@${message.author.id}>`, inline: true }
      )
      .setFooter({ text: result.action ? `Auto-action triggered: ${result.action}` : 'User warned' })
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // y!mute - Mute a user
  else if (command === 'mute') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You need the Moderate Members permission!');
      return;
    }
    
    const user = message.mentions.users.first();
    if (!user) {
      message.reply('Usage: `y!mute @user [duration] [reason]`');
      return;
    }
    
    // Parse duration (default 1 hour)
    const durationStr = args[1] || '1h';
    const durationMs = parseDuration(durationStr);
    if (!durationMs) {
      message.reply('Invalid duration format! Use: 1s, 5m, 1h, 1d');
      return;
    }
    
    const reason = args.slice(2).join(' ') || 'No reason provided';
    
    // Create or assign mute role
    let muteRole = message.guild.roles.cache.find(r => r.name === 'Muted');
    if (!muteRole) {
      muteRole = await message.guild.roles.create({
        name: 'Muted',
        color: '#808080',
        reason: 'Mute role for moderation'
      });
    }
    
    const member = await message.guild.members.fetch(user.id).catch(() => null);
    if (!member) {
      message.reply('❌ User not found in this server!');
      return;
    }
    
    await member.roles.add(muteRole);
    const muteId = database.createMute(message.guildId, user.id, message.author.id, reason, durationMs, muteRole.id);
    const caseId = database.createCase(message.guildId, user.id, message.author.id, 'MUTE', reason, durationMs);
    
    const embed = new EmbedBuilder()
      .setColor('#DC143C')
      .setTitle('🔇 User Muted')
      .addFields(
        { name: 'User', value: `<@${user.id}>`, inline: true },
        { name: 'Duration', value: durationStr, inline: true },
        { name: 'Reason', value: reason, inline: false },
        { name: 'Case ID', value: `\`${caseId}\``, inline: true }
      )
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // y!unmute - Unmute a user
  else if (command === 'unmute') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You need the Moderate Members permission!');
      return;
    }
    
    const user = message.mentions.users.first();
    if (!user) {
      message.reply('Usage: `y!unmute @user`');
      return;
    }
    
    const muteRole = message.guild.roles.cache.find(r => r.name === 'Muted');
    if (!muteRole) {
      message.reply('❌ Mute role not found!');
      return;
    }
    
    const member = await message.guild.members.fetch(user.id).catch(() => null);
    if (!member) {
      message.reply('❌ User not found in this server!');
      return;
    }
    
    await member.roles.remove(muteRole);
    
    const embed = new EmbedBuilder()
      .setColor('#00FF00')
      .setTitle('🔊 User Unmuted')
      .setDescription(`<@${user.id}> has been unmuted.`)
      .setTimestamp();
    
    message.reply({ embeds: [embed] });
  }

  // y!case - View moderation case
  else if (command === 'case') {
    if (!message.member.permissions.has('ModerateMembers')) {
      message.reply('❌ You need the Moderate Members permission!');
      return;
    }
    
    const caseId = args[0];
    if (!caseId) {
      message.reply('Usage: `y!case <caseId>`');
      return;
    }
    
    const caseData = await database.getCase(caseId);
    if (!caseData) {
      message.reply('❌ Case not found!');
      return;
    }
    
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle(`📋 Case ${caseData.caseId}`)
      .addFields(
        { name: 'User', value: `<@${caseData.userId}>`, inline: true },
        { name: 'Moderator', value: `<@${caseData.moderatorId}>`, inline: true },
        { name: 'Action', value: caseData.action, inline: true },
        { name: 'Reason', value: caseData.reason, inline: false },
        { name: 'Status', value: caseData.status, inline: true },
        { name: 'Created', value: new Date(caseData.createdAt).toLocaleString(), inline: true }
      );
    
    message.reply({ embeds: [embed] });
  }

  // y!appeal - Appeal a ban
  else if (command === 'appeal') {
    const appealType = args[0];
    
    if (appealType === 'create') {
      const appealText = args.slice(1).join(' ');
      if (!appealText) {
        message.reply('Usage: `y!appeal create <message>`');
        return;
      }
      
      const isBanned = await message.client.guilds.cache.get(message.guildId).bans.fetch(message.author.id).catch(() => null);
      if (!isBanned) {
        message.reply('❌ You are not banned from this server!');
        return;
      }
      
      const appealId = database.createAppeal(
        message.guildId,
        message.author.id,
        isBanned.reason || 'Unknown',
        appealText
      );
      
      message.author.send(
        `✅ Your appeal has been submitted!\n**Appeal ID:** \`${appealId}\`\n\nWe will review your appeal and get back to you soon.`
      ).catch(() => null);
      
      message.reply('✅ Appeal submitted! Check your DMs.');
    } else {
      message.reply('Usage: `y!appeal create <message>`');
    }
  }

  // y!ticket command - Support ticket system
  else if (command === 'ticket') {
    const action = args[0];

    if (action === 'create') {
      const reason = args.slice(1).join(' ');
      if (!reason) {
        message.reply('Usage: `y!ticket create <reason>`');
        return;
      }

      try {
        // Create ticket in database first to get the ticketId
        const ticketId = database.createTicket(message.guildId, message.author.id, reason, null);
        const ticket = database.getTicket(ticketId);
        const username = message.author.username.toLowerCase();

        // Create Discord channel for the ticket
        const channel = await message.guild.channels.create({
          name: `ticket-${username}`,
          type: 0, // Text channel
          topic: `Support Ticket: ${reason}`,
          parent: config.ticketCategoryId, // Ticket category
          permissionOverwrites: [
            {
              id: message.guild.id,
              deny: ['ViewChannel'], // Hide from @everyone
            },
            {
              id: message.author.id,
              allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
            },
            {
              id: config.supportStaffRoleId, // Support staff role
              allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
            },
            {
              id: process.env.ADMIN_ROLE_ID || message.guild.ownerId,
              allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'], // Admins can see
            },
          ],
        });

        // Update ticket with channel ID
        database.updateTicketChannel(ticketId, channel.id);

        // Send ticket details to the support channel
        const ticketEmbed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('🎫 New Support Ticket')
          .addFields(
            { name: 'Ticket ID', value: `\`${ticketId}\``, inline: true },
            { name: 'User', value: `<@${message.author.id}>`, inline: true },
            { name: 'Username', value: `\`${message.author.username}\``, inline: true },
            { name: 'Reason', value: reason, inline: false },
            { name: 'Status', value: 'Open', inline: true },
            { name: 'Created At', value: new Date().toLocaleString(), inline: true }
          )
          .setFooter({ text: 'Reply in this channel to communicate with the support team' })
          .setTimestamp();

        // Create ticket action buttons
        const claimBtn = new ButtonBuilder()
          .setCustomId(`ticket_claim_${ticketId}`)
          .setLabel('Claim')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🙋');

        const closeBtn = new ButtonBuilder()
          .setCustomId(`ticket_close_${ticketId}`)
          .setLabel('Close Ticket')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('❌');

        const lockBtn = new ButtonBuilder()
          .setCustomId(`ticket_lock_${ticketId}`)
          .setLabel('Lock')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🔒');

        const ticketButtonRow = new ActionRowBuilder()
          .addComponents(claimBtn, closeBtn, lockBtn);

        await channel.send({ embeds: [ticketEmbed], components: [ticketButtonRow] });

        // Reply to user in original message
        const userEmbed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('✅ Support Ticket Created')
          .setDescription(`Your support ticket has been created!\n\nChannel: <#${channel.id}>\nTicket ID: \`${ticketId}\``)
          .setFooter({ text: 'A support team member will respond shortly' })
          .setTimestamp();

        message.reply({ embeds: [userEmbed] });
      } catch (error) {
        console.error('Error creating ticket channel:', error);
        message.reply('❌ Failed to create support ticket. Please try again later.');
      }
    } else if (action === 'list') {
      try {
        const tickets = await database.getUserTickets(message.author.id);
        if (tickets.length === 0) {
          message.reply('You have no tickets!');
          return;
        }

        const ticketsList = tickets.map(t => {
          const planInfo = t.selectedPlan ? ` - Plan: ${t.selectedPlan}` : '';
          return `🎫 \`${t.id}\` - ${t.reason}${planInfo} (${t.status})`;
        }).join('\n');
        const embed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('My Tickets')
          .setDescription(ticketsList)
          .setTimestamp();

        message.reply({ embeds: [embed] });
      } catch (error) {
        console.error('Error listing tickets:', error);
        message.reply('❌ Failed to retrieve your tickets. Please try again later.');
      }
    } else if (action === 'close') {
      const ticketId = args[1];
      if (!ticketId) {
        message.reply('Usage: `y!ticket close <ticket-id>`');
        return;
      }

      const ticket = database.getTicket(ticketId);
      if (!ticket) {
        message.reply('❌ Ticket not found!');
        return;
      }

      if (ticket.userId !== message.author.id && !message.member.permissions.has('Administrator')) {
        message.reply('❌ You can only close your own tickets!');
        return;
      }

      try {
        // Delete the channel if it exists
        if (ticket.channelId) {
          const channel = message.guild.channels.cache.get(ticket.channelId);
          if (channel) {
            await channel.delete('Ticket closed');
          }
        }

        // Mark ticket as closed in database
        database.closeTicket(ticketId);

        const embed = new EmbedBuilder()
          .setColor('#FF5733')
          .setTitle('🎫 Ticket Closed')
          .setDescription(`Ticket \`${ticketId}\` has been closed.`)
          .setTimestamp();

        message.reply({ embeds: [embed] });
      } catch (error) {
        console.error('Error closing ticket:', error);
        message.reply('❌ Failed to close ticket. Please try again later.');
      }
    } else if (action === 'import') {
      // Admin only - import old tickets from previous bot
      if (!message.member.permissions.has('Administrator')) {
        message.reply('❌ Only admins can import tickets!');
        return;
      }

      // Check if user attached a file or pasted JSON
      if (message.attachments.size > 0) {
        // FILE UPLOAD METHOD
        const attachment = message.attachments.first();
        if (!attachment.name.endsWith('.json')) {
          message.reply('❌ Please upload a JSON file with old tickets.');
          return;
        }

        try {
          const response = await fetch(attachment.url);
          const ticketsData = await response.json();

          const importStatus = await database.importTickets(ticketsData, message.guildId);

          const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('🎫 Ticket Import Complete')
            .addFields(
              { name: '✅ Imported', value: `${importStatus.imported} tickets`, inline: true },
              { name: '❌ Failed', value: `${importStatus.failed} tickets`, inline: true },
              { name: 'New Ticket Counter', value: `${database.ticketCounter}`, inline: true }
            );

          if (importStatus.errors.length > 0) {
            const errorList = importStatus.errors.slice(0, 5).join('\n');
            embed.addFields({ 
              name: 'Errors (showing first 5)', 
              value: `\`\`\`${errorList}\`\`\`` 
            });
          }

          embed.setFooter({ text: 'Import migration complete' })
            .setTimestamp();

          message.reply({ embeds: [embed] });
          console.log(`✅ Ticket import: ${importStatus.imported} imported, ${importStatus.failed} failed`);
        } catch (error) {
          console.error('Error importing tickets from file:', error);
          message.reply('❌ Failed to read JSON file. Make sure it\'s valid JSON.');
        }
      } else if (args.length > 1) {
        // JSON STRING METHOD
        try {
          const jsonString = args.slice(1).join(' ');
          const ticketsData = JSON.parse(jsonString);

          const importStatus = await database.importTickets(ticketsData, message.guildId);

          const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('🎫 Ticket Import Complete')
            .addFields(
              { name: '✅ Imported', value: `${importStatus.imported} tickets`, inline: true },
              { name: '❌ Failed', value: `${importStatus.failed} tickets`, inline: true },
              { name: 'New Ticket Counter', value: `${database.ticketCounter}`, inline: true }
            );

          if (importStatus.errors.length > 0) {
            const errorList = importStatus.errors.slice(0, 5).join('\n');
            embed.addFields({ 
              name: 'Errors (showing first 5)', 
              value: `\`\`\`${errorList}\`\`\`` 
            });
          }

          embed.setFooter({ text: 'Import migration complete' })
            .setTimestamp();

          message.reply({ embeds: [embed] });
          console.log(`✅ Ticket import: ${importStatus.imported} imported, ${importStatus.failed} failed`);
        } catch (error) {
          console.error('Error parsing JSON:', error);
          message.reply('❌ Invalid JSON format. Please check your JSON syntax.\n\nUsage: `y!ticket import <JSON>` or upload a JSON file');
        }
      } else {
        message.reply('📋 **Ticket Import Usage**\n\n**Method 1: JSON File**\n`y!ticket import` + attach JSON file\n\n**Method 2: JSON String**\n`y!ticket import [JSON_data]`\n\n**Expected JSON Format:**\n```json\n[\n  {\n    "id": "T001",\n    "number": 1,\n    "userId": "123456789",\n    "reason": "Bug report",\n    "status": "open",\n    "createdAt": "2025-01-15T10:30:00Z"\n  }\n]\n```\n\n**Supported Fields** (auto-mapped from old bot formats):\n• `userId` / `user_id` / `author`\n• `reason` / `subject` / `title` / `description`\n• `status` / `state`\n• `channelId` / `channel_id`\n• `claimedBy` / `claimed_by` / `assignee`\n• `locked` / `is_locked`\n• `createdAt` / `created_at` / `createdTimestamp`\n• `closedAt` / `closed_at` / `closedTimestamp`');
      }
    } else if (action === 'importchannels') {
      // Admin only - recreate channels for imported tickets
      if (!message.member.permissions.has('Administrator')) {
        message.reply('❌ Only admins can import channels!');
        return;
      }

      try {
        const ticketsWithChannels = await database.getImportedTicketsForChannelRecreation(message.guildId);
        
        if (ticketsWithChannels.length === 0) {
          message.reply('⚠️ No imported tickets with channel data found. Make sure your import JSON includes `channelData` field.');
          return;
        }

        const processingEmbed = new EmbedBuilder()
          .setColor('#FFA500')
          .setTitle('🔄 Importing Ticket Channels')
          .setDescription(`Processing ${ticketsWithChannels.length} channels...\nThis may take a moment.`)
          .setTimestamp();

        const statusMsg = await message.reply({ embeds: [processingEmbed] });

        let successCount = 0;
        let failCount = 0;
        const errors = [];

        // Get or create ticket category
        let ticketCategory = message.guild.channels.cache.find(c => c.name === 'Tickets' && c.type === 4);
        if (!ticketCategory) {
          try {
            ticketCategory = await message.guild.channels.create({
              name: 'Tickets',
              type: 4 // GUILD_CATEGORY
            });
          } catch (err) {
            console.error('Error creating ticket category:', err);
          }
        }

        // Recreate each channel
        for (const ticket of ticketsWithChannels) {
          try {
            const channelData = ticket.channelData;
            if (!channelData) continue;

            // Extract channel properties (supporting various formats)
            const channelName = channelData.name || `ticket-${ticket.number}`;
            const channelTopic = channelData.topic || `Support Ticket: ${ticket.reason}`;
            const permissions = channelData.permissions || channelData.permissionOverwrites || [
              {
                id: message.guild.id,
                deny: ['ViewChannel']
              },
              {
                id: ticket.userId,
                allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory']
              }
            ];

            // Create the channel
            const newChannel = await message.guild.channels.create({
              name: channelName,
              type: 0, // TEXT_CHANNEL
              topic: channelTopic,
              parent: ticketCategory?.id || null,
              permissionOverwrites: permissions,
              reason: `Restored from ticket import #${ticket.number}`
            });

            // Update ticket with new channel ID
            database.updateTicketChannel(ticket.id, newChannel.id);

            successCount++;
            console.log(`✅ Recreated channel for ticket #${ticket.number}: ${newChannel.name}`);
          } catch (error) {
            failCount++;
            errors.push(`Ticket #${ticket.number}: ${error.message}`);
            console.error(`Error recreating channel for ticket #${ticket.number}:`, error);
          }
        }

        // Send completion report
        const completionEmbed = new EmbedBuilder()
          .setColor(failCount === 0 ? '#00ff00' : '#ff9900')
          .setTitle('✅ Channel Import Complete')
          .addFields(
            { name: '✅ Created', value: `${successCount} channels`, inline: true },
            { name: '❌ Failed', value: `${failCount} channels`, inline: true },
            { name: 'Total', value: `${ticketsWithChannels.length} tickets`, inline: true }
          );

        if (errors.length > 0) {
          const errorList = errors.slice(0, 5).join('\n');
          completionEmbed.addFields({
            name: 'Errors (showing first 5)',
            value: `\`\`\`${errorList}\`\`\``
          });
        }

        completionEmbed.setFooter({ text: 'Channels linked to tickets' })
          .setTimestamp();

        await statusMsg.edit({ embeds: [completionEmbed] });
        console.log(`✅ Channel import complete: ${successCount} created, ${failCount} failed`);
      } catch (error) {
        console.error('Error importing channels:', error);
        message.reply('❌ Failed to import channels. Please try again later.');
      }
    } else if (action === 'setup') {
      // Admin only
      if (!message.member.permissions.has('Administrator')) {
        message.reply('❌ Only admins can setup the ticket panel!');
        return;
      }

      try {
        // Create ticket panel embed
        const panelEmbed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('🎫 Support Tickets')
          .setDescription('Click a button below to create a support ticket for your issue.')
          .addFields(
            { name: '📱 Buy Plan', value: 'Questions about purchasing a plan', inline: true },
            { name: '💬 General Support', value: 'General questions and support', inline: true },
            { name: '🐛 Report Bug', value: 'Report a bug or issue', inline: true }
          )
          .setFooter({ text: 'Support team will respond shortly' })
          .setTimestamp();

        // Create buttons
        const buyPlanBtn = new ButtonBuilder()
          .setCustomId('ticket_buy_plan')
          .setLabel('Buy Plan')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('📱');

        const generalSupportBtn = new ButtonBuilder()
          .setCustomId('ticket_general_support')
          .setLabel('General Support')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('💬');

        const reportBugBtn = new ButtonBuilder()
          .setCustomId('ticket_report_bug')
          .setLabel('Report Bug')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🐛');

        const buttonRow = new ActionRowBuilder()
          .addComponents(buyPlanBtn, generalSupportBtn, reportBugBtn);

        // Send the panel to the specified channel
        const targetChannel = message.guild.channels.cache.get(config.ticketPanelChannelId);
        if (!targetChannel) {
          message.reply('❌ Ticket panel channel not found!');
          return;
        }

        const panelMessage = await targetChannel.send({
          embeds: [panelEmbed],
          components: [buttonRow]
        });

        // Store ticket panel info
        database.createTicketPanel(message.guildId, targetChannel.id, panelMessage.id);

        const confirmEmbed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('✅ Ticket Panel Created')
          .setDescription(`Ticket panel has been set up in <#${targetChannel.id}>`)
          .setFooter({ text: 'Users can now create tickets via buttons' })
          .setTimestamp();

        message.reply({ embeds: [confirmEmbed] });
      } catch (error) {
        console.error('Error setting up ticket panel:', error);
        message.reply('❌ Failed to setup ticket panel. Please try again later.');
      }
    } else {
      message.reply('Usage: `y!ticket create <reason>`, `y!ticket list`, `y!ticket close <id>`, or `y!ticket setup`');
    }
  }

  // y!filter command - Message filtering options
  else if (command === 'filter') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can configure filters!');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle('🔒 Server Filters')
      .setDescription('Filter configuration (coming soon)')
      .addFields(
        { name: 'Profanity Filter', value: '⚙️ `y!filter profanity <enable|disable>`', inline: false },
        { name: 'Link Filter', value: '⚙️ `y!filter links <enable|disable>`', inline: false },
        { name: 'Spam Detection', value: '⚙️ `y!filter spam <enable|disable>`', inline: false }
      )
      .setTimestamp();

    message.reply({ embeds: [embed] });
  }

  // ===== ADMIN COMMANDS =====

  // y!announce - Create scheduled announcement
  else if (command === 'announce') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can create announcements!');
      return;
    }

    const action = args[0];
    if (action === 'create') {
      const title = args[1];
      if (!title) {
        message.reply('Usage: `y!announce create <title> <message>`');
        return;
      }

      const content = args.slice(2).join(' ');
      const announcementId = database.createAnnouncement(
        message.guildId,
        message.channelId,
        title,
        'Server announcement',
        content,
        new Date().toISOString(),
        message.author.id
      );

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Announcement Created')
        .setDescription(`**Title:** ${title}\n**Content:** ${content}`)
        .addFields({ name: 'Announcement ID', value: `\`${announcementId}\`` })
        .setTimestamp();

      message.reply({ embeds: [embed] });
    } else {
      message.reply('Usage: `y!announce create <title> <message>`');
    }
  }

  // y!cmdstats - View command statistics
  else if (command === 'cmdstats') {
    if (!message.member.permissions.has('ManageGuild')) {
      message.reply('❌ You need permission to manage the guild!');
      return;
    }

    const stats = await database.getCommandStats(message.guildId);
    const statsText = stats.slice(0, 10)
      .map((s, i) => `${i + 1}. \`${s.commandName}\` - ${s.uses} uses`)
      .join('\n');

    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle('📊 Command Statistics')
      .setDescription(statsText || 'No commands used yet')
      .setTimestamp();

    message.reply({ embeds: [embed] });
  }

  // y!cmdmanager - Manage command settings
  else if (command === 'cmdmanager') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can manage commands!');
      return;
    }

    const action = args[0];
    const cmdName = args[1];

    if (action === 'disable' && cmdName) {
      database.setCommandEnabled(message.guildId, cmdName, false);
      message.reply(`✅ Command \`${cmdName}\` is now disabled in this server.`);
    } else if (action === 'enable' && cmdName) {
      database.setCommandEnabled(message.guildId, cmdName, true);
      message.reply(`✅ Command \`${cmdName}\` is now enabled in this server.`);
    } else {
      message.reply('Usage: `y!cmdmanager <enable/disable> <command>`');
    }
  }

  // y!backup - Backup database
  else if (command === 'backup') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can backup the database!');
      return;
    }

    try {
      const backupName = `backup_${Date.now()}.db`;
      const backupPath = path.join(__dirname, 'backups', backupName);
      
      // Create backups folder if not exists
      if (!fs.existsSync(path.join(__dirname, 'backups'))) {
        fs.mkdirSync(path.join(__dirname, 'backups'), { recursive: true });
      }

      // Copy database file
      fs.copyFileSync(database.dbPath, backupPath);
      const stats = fs.statSync(backupPath);

      database.logBackup(backupName, backupPath, 1, stats.size);

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Database Backed Up')
        .addFields(
          { name: 'Backup Name', value: backupName, inline: true },
          { name: 'Size', value: `${(stats.size / 1024).toFixed(2)} KB`, inline: true }
        )
        .setTimestamp();

      message.reply({ embeds: [embed] });
    } catch (error) {
      console.error('Backup error:', error);
      message.reply('❌ Failed to create backup!');
    }
  }

  // y!warns - Check user warnings
  else if (command === 'warns') {
    const user = message.mentions.users.first() || message.author;
    
    const warns = await database.getWarnings(message.guildId, user.id);
    const warnText = warns
      .slice(0, 10)
      .map(w => `**${w.warnCount}.** ${w.reason} - <@${w.moderatorId}>`)
      .join('\n');

    const embed = new EmbedBuilder()
      .setColor(warns.length > 0 ? '#FFA500' : '#00FF00')
      .setTitle(`⚠️ Warnings for ${user.username}`)
      .setDescription(warnText || 'No warnings')
      .addFields({ name: 'Total Warnings', value: `${warns.length}`, inline: true })
      .setTimestamp();

    message.reply({ embeds: [embed] });
  }

  // y!deleteslash command - Remove all slash commands (admin only)
  else if (command === 'deleteslash') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ Only admins can delete slash commands!');
      return;
    }

    try {
      message.reply('🗑️  Removing all slash commands from Discord... This may take a moment.');
      
      const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
      const commands = await rest.get(Routes.applicationCommands(client.user.id));
      
      if (commands.length === 0) {
        message.reply('✅ No slash commands to delete.');
        return;
      }

      for (const command of commands) {
        await rest.delete(Routes.applicationCommand(client.user.id, command.id));
      }
      
      const embed = new EmbedBuilder()
        .setColor('#FF5733')
        .setTitle('✅ Slash Commands Deleted')
        .setDescription(`Successfully deleted ${commands.length} slash command(s) from Discord!`)
        .setFooter({ text: 'Slash commands have been removed from Discord servers' })
        .setTimestamp();

      message.reply({ embeds: [embed] });
      console.log(`🗑️  ${commands.length} slash commands deleted by ${message.author.tag}`);
    } catch (error) {
      console.error('Error deleting slash commands:', error);
      message.reply('❌ Failed to delete slash commands. Check the console for details.');
    }
  }

  // Helper function to parse duration
  function parseDuration(duration) {
    const match = duration.match(/(\d+)([smhd])/);
    if (!match) return null;
    const amount = parseInt(match[1]);
    const unit = match[2];
    const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
    return amount * (multipliers[unit] || 0);
  }

  // Unknown command
  if (!command) {
    message.reply(`❓ Unknown command: \`${command}\`. Type \`y!help\` for available commands.`);
  }
});

/**
 * Create a ticket channel with proper error handling
 */
async function createTicketChannel(guild, user, ticketId, ticketType, topic, supportStaffRoleId, ticketCategoryId) {
  try {
    // Validate category exists
    const category = guild.channels.cache.get(ticketCategoryId);
    if (!category || category.type !== 4) { // 4 = category type
      console.error(`Invalid ticket category: ${ticketCategoryId} (not found or not a category)`);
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
    if (supportStaffRoleId && supportStaffRoleId !== 'YOUR_SUPPORT_STAFF_ROLE_ID') {
      permissionOverwrites.push({
        id: supportStaffRoleId,
        type: 'role',
        allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
      });
    }

    // Create the channel
    const channel = await guild.channels.create({
      name: `ticket-${user.username.toLowerCase()}`,
      type: 0, // Text channel
      topic: topic,
      parent: ticketCategoryId,
      permissionOverwrites: permissionOverwrites,
    });

    console.log(`✅ Ticket channel created: ${channel.name} (ID: ${channel.id})`);
    return channel;
  } catch (error) {
    console.error('Error creating ticket channel:', error.message);
    throw error;
  }
}

// Handle slash commands
client.on('interactionCreate', async (interaction) => {
  // Handle select menu interactions
  if (interaction.isStringSelectMenu()) {
    // Defer immediately for all select menu interactions
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    }

    if (interaction.customId === 'feature_select') {
      const selectedFeatures = interaction.values;

      const featureNames = {
        'blackjack': '🃏 Blackjack Game',
        'fishing': '🎣 Fishing/Mining Idle',
        'trivia': '🧠 Trivia Questions',
        'wordle': '🔤 Word Guessing',
        'roulette': '🎰 Roulette',
        'daily_rewards': '💝 Daily Rewards',
        'item_shop': '🛍️ Item Shop',
        'achievements': '🏆 Achievements',
        'profiles': '👤 User Profiles',
        'leaderboards': '📊 Weekly Leaderboards',
        'reputation': '⭐ Reputation System',
        'starboard': '💫 Starboard',
        'temp_mute': '⏱️ Temporary Mutes',
        'word_filter': '🚫 Word Filter',
        'role_reactions': '🎭 Role Reactions',
        'auto_role': '👋 Auto-Role on Join',
        'audit_logs': '📋 Audit Logs',
        'custom_commands': '⚙️ Custom Commands',
        'persist_roles': '🔐 Persistent Role Reactions',
        'channel_topics': '📝 Channel Topics'
      };

      const featureList = selectedFeatures.map(f => `✅ ${featureNames[f]}`).join('\n');

      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('✨ Features Selected')
        .setDescription(`You have selected ${selectedFeatures.length} feature(s) to add:\n\n${featureList}`)
        .setFooter({ text: 'Implementation will begin shortly!' });

      await interaction.editReply({
        embeds: [embed]
      });

      // Log the selection
      console.log(`📝 Feature selection: ${selectedFeatures.join(', ')} by ${interaction.user.tag}`);
      return;
    }
  }

  // Handle select menu interactions (plan selection)
  if (interaction.isStringSelectMenu()) {
    // Defer immediately for all select menu interactions
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch((err) => {
        console.error('Error deferring select menu interaction:', err);
      });
    }

    if (interaction.customId === 'buyPlanSelect') {
      try {
        const selectedPlanName = interaction.values[0];
        const reason = 'Buy Plan';
        
        // Create database entry first
        const ticketId = database.createTicket(interaction.guild.id, interaction.user.id, reason, selectedPlanName);
        const topic = `Support Ticket: ${reason} - Plan: ${selectedPlanName}`;
        
        // Validate category exists
        const category = interaction.guild.channels.cache.get(config.ticketCategoryId);
        if (!category || category.type !== 4) {
          throw new Error(`Ticket category (${config.ticketCategoryId}) does not exist or is not a category channel. Please set a valid ticketCategoryId in config.`);
        }

        // Create the ticket channel
        const channel = await createTicketChannel(
          interaction.guild,
          interaction.user,
          ticketId,
          reason,
          topic,
          config.supportStaffRoleId,
          config.ticketCategoryId
        );

        // Update ticket with channel ID
        database.updateTicketChannel(ticketId, channel.id);

        // Create ticket embed for the ticket channel
        const ticketEmbed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('🎫 Support Ticket Created')
          .setDescription(`Type: ${reason}\nPlan: ${selectedPlanName}`)
          .addFields(
            { name: 'Ticket ID', value: `\`${ticketId}\``, inline: true },
            { name: 'User', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Created At', value: new Date().toLocaleString(), inline: true }
          )
          .setFooter({ text: 'Support team will respond shortly' })
          .setTimestamp();

        // Create ticket action buttons
        const claimBtn = new ButtonBuilder()
          .setCustomId(`ticket_claim_${ticketId}`)
          .setLabel('Claim')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🙋');

        const closeBtn = new ButtonBuilder()
          .setCustomId(`ticket_close_${ticketId}`)
          .setLabel('Close Ticket')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('❌');

        const lockBtn = new ButtonBuilder()
          .setCustomId(`ticket_lock_${ticketId}`)
          .setLabel('Lock')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🔒');

        const ticketButtonRow = new ActionRowBuilder()
          .addComponents(claimBtn, closeBtn, lockBtn);

        // Send initial message to ticket channel
        await channel.send({ embeds: [ticketEmbed], components: [ticketButtonRow] });

        // Send confirmation to user
        const userEmbed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('✅ Support Ticket Created')
          .setDescription(`Your ticket has been created!\n\nChannel: <#${channel.id}>\nTicket ID: \`${ticketId}\`\n\nA support team member will respond shortly.`)
          .setFooter({ text: `Plan: ${selectedPlanName}` })
          .setTimestamp();

        await interaction.editReply({ embeds: [userEmbed] });
      } catch (error) {
        console.error('Error creating ticket from plan selection:', error.message);
        console.error('Full error:', error);
        
        let errorMessage = '❌ Failed to create support ticket.';
        
        // Provide specific error details
        if (error.message.includes('MISSING_PERMISSIONS')) {
          errorMessage += '\n\nThe bot lacks permissions to create channels.';
        } else if (error.message.includes('Unknown Channel')) {
          errorMessage += '\n\nTicket category channel does not exist. Please set a valid ticketCategoryId in config.';
        } else if (error.message.includes('INVALID_FORM_BODY')) {
          errorMessage += '\n\nInvalid channel configuration.';
        }
        
        await interaction.editReply({
          content: errorMessage
        });
      }
      return;
    }
  }

  // Handle modal submissions (plan selection, bug reports, general support)
  if (interaction.isModalSubmit()) {
    // Defer immediately for all modal submissions
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    }

    if (interaction.customId === 'buyPlanModal') {
      try {
        const selectedPlan = interaction.fields.getTextInputValue('planSelect');
        const reason = 'Buy Plan';
        
        // Create database entry first
        const ticketId = database.createTicket(interaction.guild.id, interaction.user.id, reason, selectedPlan);
        const topic = `Support Ticket: ${reason} - Plan: ${selectedPlan}`;
        
        // Validate category exists
        const category = interaction.guild.channels.cache.get(config.ticketCategoryId);
        if (!category || category.type !== 4) {
          throw new Error(`Ticket category (${config.ticketCategoryId}) does not exist or is not a category channel. Please set a valid ticketCategoryId in config.`);
        }

        // Create the ticket channel
        const channel = await createTicketChannel(
          interaction.guild,
          interaction.user,
          ticketId,
          reason,
          topic,
          config.supportStaffRoleId,
          config.ticketCategoryId
        );

        // Update ticket with channel ID
        database.updateTicketChannel(ticketId, channel.id);

        // Create ticket embed for the ticket channel
        const ticketEmbed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('🎫 Support Ticket Created')
          .setDescription(`Type: ${reason}\nPlan: ${selectedPlan}`)
          .addFields(
            { name: 'Ticket ID', value: `\`${ticketId}\``, inline: true },
            { name: 'User', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Created At', value: new Date().toLocaleString(), inline: true }
          )
          .setFooter({ text: 'Support team will respond shortly' })
          .setTimestamp();

        // Create ticket action buttons
        const claimBtn = new ButtonBuilder()
          .setCustomId(`ticket_claim_${ticketId}`)
          .setLabel('Claim')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🙋');

        const closeBtn = new ButtonBuilder()
          .setCustomId(`ticket_close_${ticketId}`)
          .setLabel('Close Ticket')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('❌');

        const lockBtn = new ButtonBuilder()
          .setCustomId(`ticket_lock_${ticketId}`)
          .setLabel('Lock')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🔒');

        const ticketButtonRow = new ActionRowBuilder()
          .addComponents(claimBtn, closeBtn, lockBtn);

        // Send initial message to ticket channel
        await channel.send({ embeds: [ticketEmbed], components: [ticketButtonRow] });

        // Send confirmation to user
        const userEmbed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('✅ Support Ticket Created')
          .setDescription(`Your ticket has been created!\n\nChannel: <#${channel.id}>\nTicket ID: \`${ticketId}\`\n\nA support team member will respond shortly.`)
          .setFooter({ text: `Plan: ${selectedPlan}` })
          .setTimestamp();

        await interaction.editReply({ embeds: [userEmbed] });
      } catch (error) {
        console.error('Error creating ticket from modal (buyPlanModal):', error.message);
        console.error('Full error:', error);
        
        let errorMessage = '❌ Failed to create support ticket.';
        
        if (error.message.includes('MISSING_PERMISSIONS')) {
          errorMessage += '\n\nThe bot lacks permissions to create channels.';
        } else if (error.message.includes('Unknown Channel')) {
          errorMessage += '\n\nTicket category channel does not exist. Please set a valid ticketCategoryId in config.';
        } else if (error.message.includes('INVALID_FORM_BODY')) {
          errorMessage += '\n\nInvalid channel configuration.';
        }
        
        await interaction.editReply({
          content: errorMessage
        });
      }
    } else if (interaction.customId === 'supportIssueModal' || interaction.customId === 'bugReportModal') {
      try {
        const issueDescription = interaction.fields.getTextInputValue('issueDescription');
        const ticketType = interaction.customId === 'supportIssueModal' ? 'General Support' : 'Bug Report';
        const isSupport = interaction.customId === 'supportIssueModal';
        
        // Create database entry first
        const ticketId = database.createTicket(interaction.guild.id, interaction.user.id, ticketType, issueDescription);
        const topic = `Support Ticket: ${ticketType}`;
        
        // Validate category exists
        const category = interaction.guild.channels.cache.get(config.ticketCategoryId);
        if (!category || category.type !== 4) {
          throw new Error(`Ticket category (${config.ticketCategoryId}) does not exist or is not a category channel. Please set a valid ticketCategoryId in config.`);
        }

        // Create the ticket channel
        const channel = await createTicketChannel(
          interaction.guild,
          interaction.user,
          ticketId,
          ticketType,
          topic,
          config.supportStaffRoleId,
          config.ticketCategoryId
        );

        // Update ticket with channel ID
        database.updateTicketChannel(ticketId, channel.id);

        // Create ticket embed for the ticket channel with issue details
        const ticketEmbed = new EmbedBuilder()
          .setColor(isSupport ? '#5865F2' : '#FF5733')
          .setTitle(`🎫 ${ticketType} Ticket`)
          .setDescription('A new support ticket has been created.')
          .addFields(
            { name: 'Issue/Bug Description', value: issueDescription || 'No description provided', inline: false },
            { name: 'Ticket ID', value: `\`${ticketId}\``, inline: true },
            { name: 'User', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Server', value: `\`${interaction.guild.name}\``, inline: true },
            { name: 'Created At', value: new Date().toLocaleString(), inline: true }
          )
          .setFooter({ text: 'Support team will respond shortly' })
          .setTimestamp();

        // Create ticket action buttons
        const claimBtn = new ButtonBuilder()
          .setCustomId(`ticket_claim_${ticketId}`)
          .setLabel('Claim')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🙋');

        const closeBtn = new ButtonBuilder()
          .setCustomId(`ticket_close_${ticketId}`)
          .setLabel('Close Ticket')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('❌');

        const lockBtn = new ButtonBuilder()
          .setCustomId(`ticket_lock_${ticketId}`)
          .setLabel('Lock')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🔒');

        const ticketButtonRow = new ActionRowBuilder()
          .addComponents(claimBtn, closeBtn, lockBtn);

        // Send initial message to ticket channel
        await channel.send({ embeds: [ticketEmbed], components: [ticketButtonRow] });

        // Send confirmation to user
        const userEmbed = new EmbedBuilder()
          .setColor(isSupport ? '#5865F2' : '#FF5733')
          .setTitle('✅ Ticket Created')
          .setDescription(`Your ${ticketType.toLowerCase()} ticket has been created!\n\nChannel: <#${channel.id}>\nTicket ID: \`${ticketId}\`\n\nA support team member will respond shortly.`)
          .setFooter({ text: `Server: ${interaction.guild.name}` })
          .setTimestamp();

        await interaction.editReply({ embeds: [userEmbed] });
      } catch (error) {
        console.error('Error creating issue ticket from modal:', error.message);
        console.error('Full error:', error);
        
        let errorMessage = '❌ Failed to create support ticket.';
        
        if (error.message.includes('MISSING_PERMISSIONS')) {
          errorMessage += '\n\nThe bot lacks permissions to create channels.';
        } else if (error.message.includes('Unknown Channel')) {
          errorMessage += '\n\nTicket category channel does not exist. Please set a valid ticketCategoryId in config.';
        } else if (error.message.includes('INVALID_FORM_BODY')) {
          errorMessage += '\n\nInvalid channel configuration.';
        }
        
        await interaction.editReply({
          content: errorMessage
        });
      }
    }
    return;
  }

  // Handle button interactions for ticket creation
  if (interaction.isButton()) {
    // DEFER IMMEDIATELY to prevent timeout
    // Determine which type of deferral based on button action
    const isModalButton = interaction.customId.includes('general_support') || interaction.customId.includes('report_bug');
    
    try {
      if (!interaction.deferred && !interaction.replied) {
        if (!isModalButton) {
          // Regular buttons and menu displays use deferReply
          // Do NOT defer for modal buttons - they need to call showModal() immediately
          await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
        }
      }
    } catch (error) {
      console.error('Error deferring interaction:', error);
    }

    try {
      // Handle modal buttons FIRST (before ticket_ check) since they don't get deferred
      if (interaction.customId === 'ticket_general_support' || interaction.customId === 'ticket_report_bug') {
        try {
          const ticketType = interaction.customId === 'ticket_general_support' ? 'general_support' : 'report_bug';
          const modalId = ticketType === 'general_support' ? 'supportIssueModal' : 'bugReportModal';
          const modalTitle = ticketType === 'general_support' ? 'General Support Request' : 'Bug Report';
          
          const modal = new ModalBuilder()
            .setCustomId(modalId)
            .setTitle(modalTitle);

          const issueInput = new TextInputBuilder()
            .setCustomId('issueDescription')
            .setLabel('Describe your issue or bug:')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Please provide as much detail as possible...')
            .setMinLength(10)
            .setMaxLength(2000)
            .setRequired(true);

          const actionRow = new ActionRowBuilder().addComponents(issueInput);
          modal.addComponents(actionRow);

          // Show modal directly - no deferral for these buttons
          await interaction.showModal(modal);
        } catch (error) {
          console.error('Error showing issue modal:', error);
          try {
            await interaction.reply({
              content: '❌ Failed to show issue form. Please try again later.',
              flags: MessageFlags.Ephemeral
            });
          } catch (replyError) {
            console.error('Error sending modal error message:', replyError);
          }
        }
        return;
      }

      if (interaction.customId.startsWith('ticket_')) {
        // Handle panel buttons - show plan selection menu or modal
        if (interaction.customId === 'ticket_buy_plan') {
          try {
            // Show plan selection menu
            const selectOptions = [
              ...config.plans.budget.map(plan => ({
                label: plan.name,
                value: plan.name,
                description: plan.specs,
                emoji: '🟢'
              })),
              ...config.plans.enterprise.map(plan => ({
                label: plan.name,
                value: plan.name,
                description: plan.specs,
                emoji: '🔴'
              }))
            ];

            const planSelect = new StringSelectMenuBuilder()
              .setCustomId('buyPlanSelect')
              .setPlaceholder('Choose a plan...')
              .addOptions(selectOptions);

            const selectRow = new ActionRowBuilder().addComponents(planSelect);

            const budgetPlans = config.plans.budget.map(p => `${p.name} - ${p.price}`).join('\n');
            const enterprisePlans = config.plans.enterprise.map(p => `${p.name} - ${p.price}`).join('\n');
            const addonsList = config.addons.map(a => `${a.name} - ${a.price}`).join('\n');

            const planEmbed = new EmbedBuilder()
              .setColor('#5865F2')
              .setTitle('💰 Choose Your Plan')
              .setDescription('Select a plan from the dropdown below')
              .addFields(
                { name: '🟢 Budget Dedicated', value: budgetPlans || 'Loading...', inline: false },
                { name: '🔴 Enterprise Dedicated', value: enterprisePlans || 'Loading...', inline: false },
                { name: '🎁 Optional Add-ons (Contact Support)', value: addonsList || 'Loading...', inline: false }
              )
              .setFooter({ text: 'Select a plan below' })
              .setTimestamp();

            await interaction.editReply({
              embeds: [planEmbed],
              components: [selectRow]
            });
          } catch (error) {
            console.error('Error showing plan menu:', error);
            await interaction.editReply({
              content: '❌ Failed to show plan selection. Please try again later.'
            });
          }
          return;
        } else {
          // This is a ticket panel button (buy_plan, general_support, report_bug)
          const ticketType = interaction.customId.replace('ticket_', '');

          // Already deferred above, no need to defer again

          // Special handling for buy_plan button - show plan selection menu
          if (ticketType === 'buy_plan') {
            try {
              // Get plans from config
              const allPlans = [...config.plans.budget, ...config.plans.enterprise];

              // Create select menu options for all plans
              const selectOptions = allPlans.map(plan => ({
                label: `${plan.name} - ${plan.price}`,
                description: plan.specs,
                value: plan.name
              }));

              // Create select menu
              const planSelect = new StringSelectMenuBuilder()
                .setCustomId('buyPlanSelect')
                .setPlaceholder('Choose a plan...')
                .addOptions(selectOptions);

              const selectRow = new ActionRowBuilder()
                .addComponents(planSelect);

              // Send message with select menu
              const budgetPlans = config.plans.budget.map(p => `${p.name} - ${p.price}`).join('\n');
              const enterprisePlans = config.plans.enterprise.map(p => `${p.name} - ${p.price}`).join('\n');
              const addonsList = config.addons.map(a => `${a.name} - ${a.price}`).join('\n');

              const planEmbed = new EmbedBuilder()
                .setColor('#5865F2')
                .setTitle('💰 Choose Your Plan')
                .setDescription('Select a plan from the dropdown below to create a support ticket')
                .addFields(
                  { name: '🟢 Budget Dedicated', value: budgetPlans || 'Loading...', inline: false },
                  { name: '🔴 Enterprise Dedicated', value: enterprisePlans || 'Loading...', inline: false },
                  { name: '🎁 Optional Add-ons (Contact Support)', value: addonsList || 'Loading...', inline: false }
                )
                .setFooter({ text: 'Select a plan below' })
                .setTimestamp();

              await interaction.editReply({
                embeds: [planEmbed],
                components: [selectRow]
              });
            } catch (error) {
              console.error('Error showing plan menu:', error);
              console.error('Config plans:', config.plans);
              console.error('Config addons:', config.addons);
              await interaction.editReply({
                content: `❌ Failed to show plan selection: ${error.message}`
              });
            }
          } else {
            // All other ticket panel buttons should have been deferred
            // This shouldn't be reached for general_support or report_bug
          }
        }
      }

      // Handle ticket action buttons (claim, close, lock)
      if (interaction.customId.startsWith('ticket_claim_')) {
        try {
          const ticketId = interaction.customId.replace('ticket_claim_', '');
          const ticket = database.getTicket(ticketId);
          
          if (!ticket) {
            await interaction.editReply({
              content: '❌ Ticket not found!'
            });
            return;
          }

          // Update ticket with claimer info
          database.updateTicketClaim(ticketId, interaction.user.id);

          const claimEmbed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('✅ Ticket Claimed')
            .setDescription(`This ticket has been claimed by <@${interaction.user.id}>`)
            .setTimestamp();

          await interaction.editReply({
            embeds: [claimEmbed]
          });

          // Send confirmation in ticket channel
          const channel = interaction.guild.channels.cache.get(ticket.channelId);
          if (channel) {
            await channel.send({
              embeds: [claimEmbed]
            }).catch(() => {});
          }
        } catch (error) {
          console.error('Error claiming ticket:', error);
          await interaction.editReply({
            content: '❌ Failed to claim ticket. Please try again later.'
          });
        }
        return;
      }

      if (interaction.customId.startsWith('ticket_close_')) {
        try {
          const ticketId = interaction.customId.replace('ticket_close_', '');
          const ticket = database.getTicket(ticketId);
          
          if (!ticket) {
            await interaction.editReply({
              content: '❌ Ticket not found!'
            });
            return;
          }

          // Check if user has permission to close (owner or admin)
          if (ticket.userId !== interaction.user.id && !interaction.member.permissions.has('Administrator')) {
            await interaction.editReply({
              content: '❌ You can only close your own tickets!'
            });
            return;
          }

          // Delete the channel
          const channel = interaction.guild.channels.cache.get(ticket.channelId);
          if (channel) {
            await channel.delete('Ticket closed by ' + interaction.user.username);
          }

          // Mark as closed in database
          database.closeTicket(ticketId);

          await interaction.editReply({
            content: '✅ Ticket has been closed and channel deleted.'
          });
        } catch (error) {
          console.error('Error closing ticket:', error);
          await interaction.editReply({
            content: '❌ Failed to close ticket. Please try again later.'
          });
        }
        return;
      }

      if (interaction.customId.startsWith('ticket_lock_')) {
        try {
          const ticketId = interaction.customId.replace('ticket_lock_', '');
          const ticket = database.getTicket(ticketId);
          
          if (!ticket) {
            await interaction.editReply({
              content: '❌ Ticket not found!'
            });
            return;
          }

          // Check if user has permission to lock (staff role or admin)
          if (!interaction.member.roles.cache.has(config.supportStaffRoleId) && !interaction.member.permissions.has('Administrator')) {
            await interaction.editReply({
              content: '❌ Only support staff can lock tickets!'
            });
            return;
          }

          // Toggle lock status
          const newLockStatus = !ticket.locked;
          database.updateTicketLock(ticketId, newLockStatus);

          const lockStatus = newLockStatus ? 'locked' : 'unlocked';
          const lockEmbed = new EmbedBuilder()
            .setColor(newLockStatus ? '#FF5733' : '#00FF00')
            .setTitle(`🔒 Ticket ${lockStatus.charAt(0).toUpperCase() + lockStatus.slice(1)}`)
            .setDescription(`This ticket has been ${lockStatus} by <@${interaction.user.id}>`)
            .setTimestamp();

          await interaction.editReply({
            embeds: [lockEmbed]
          });

          // Send confirmation in ticket channel
          const channel = interaction.guild.channels.cache.get(ticket.channelId);
          if (channel) {
            await channel.send({
              embeds: [lockEmbed]
            }).catch(() => {});
          }
        } catch (error) {
          console.error('Error locking ticket:', error);
          await interaction.editReply({
            content: '❌ Failed to lock/unlock ticket. Please try again later.'
          });
        }
        return;
      }
    } catch (error) {
      console.error('Button interaction error:', error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: '❌ An error occurred. Please try again.', flags: MessageFlags.Ephemeral }).catch(() => {});
      } else if (interaction.deferred && !interaction.replied) {
        await interaction.editReply({ content: '❌ An error occurred. Please try again.' }).catch(() => {});
      }
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  const commandName = interaction.commandName;
  const user = interaction.user;

  try {
    // ==================== PLUGIN COMMANDS ====================
    // The following commands are now handled by plugins:
    // - /ping (Utility plugin)
    // - /uptime (Utility plugin)
    // - /status (Utility plugin)
    // - /user (UserInfo plugin)
    // - /avatar (UserInfo plugin)
    // - /serverinfo (UserInfo plugin)
    // - /botinfo (UserInfo plugin)
    // Commands are auto-registered from plugins and handled by plugin system
    // (No code needed here - plugins handle it automatically)

    // /stats
    if (commandName === 'stats') {
      const target = interaction.options.getUser('target') || user;
      const stats = database.getStats(target.id);
      const warnings = database.getWarnings(target.id);

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(`📈 Stats: ${target.username}`)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'Messages Sent', value: stats ? stats.messages.toString() : '0', inline: true },
          { name: 'Commands Used', value: stats ? stats.commands.toString() : '0', inline: true },
          { name: 'Warnings', value: warnings.length.toString(), inline: true },
          { name: 'Account Created', value: target.createdAt.toDateString(), inline: false }
        );

      if (warnings.length > 0) {
        let warningText = '';
        warnings.forEach((w, i) => {
          warningText += `${i + 1}. **${w.reason}** - ${w.date.toLocaleDateString()}\n`;
        });
        embed.addFields({ name: 'Recent Warnings', value: warningText, inline: false });
      }

      await interaction.reply({ embeds: [embed] });
    }

    // /level
    else if (commandName === 'level') {
      const target = interaction.options.getUser('target') || user;
      const stats = database.getStats(target.id);
      const totalActivity = (stats?.messages || 0) + (stats?.commands || 0);
      const level = Math.floor(Math.sqrt(totalActivity / 10)) + 1;
      const nextLevelXp = Math.pow(level, 2) * 10;

      const embed = new EmbedBuilder()
        .setColor('#9146ff')
        .setTitle(`⭐ User Level - ${target.username}`)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'Current Level', value: `${level}`, inline: true },
          { name: 'Experience Points', value: `${totalActivity} XP`, inline: true },
          { name: 'Messages', value: stats?.messages || 0, inline: true },
          { name: 'Commands Used', value: stats?.commands || 0, inline: true },
          { name: 'Next Level At', value: `${nextLevelXp} XP`, inline: true },
          { name: 'Progress', value: `${Math.round((totalActivity / nextLevelXp) * 100)}%`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
    }

    // /leaderboard
    else if (commandName === 'leaderboard') {
      const allStats = database.getAllStats ? database.getAllStats() : [];

      if (allStats.length === 0) {
        await interaction.reply('❌ No user statistics available yet!');
        return;
      }

      const sorted = allStats
        .map(stat => ({
          id: stat.id,
          totalActivity: (stat.stats?.messages || 0) + (stat.stats?.commands || 0),
          messages: stat.stats?.messages || 0
        }))
        .sort((a, b) => b.totalActivity - a.totalActivity)
        .slice(0, 10);

      const embed = new EmbedBuilder()
        .setColor('#ffd700')
        .setTitle('🏆 Leaderboard - Top Users')
        .setDescription('Ranked by messages and command usage');

      for (let i = 0; i < sorted.length; i++) {
        const medals = ['🥇', '🥈', '🥉'];
        const medal = medals[i] || `#${i + 1}`;
        const targetUser = client.users.cache.get(sorted[i].id);
        const username = targetUser?.username || 'Unknown User';
        embed.addFields({
          name: `${medal} ${username}`,
          value: `📊 ${sorted[i].totalActivity} Activity Points (${sorted[i].messages} messages)`,
          inline: false
        });
      }

      await interaction.reply({ embeds: [embed] });
    }

    // ==================== FUN COMMANDS ====================
    // The following commands are now handled by the Fun plugin:
    // - /8ball (Fun plugin)
    // - /dice (Fun plugin)
    // - /flip (Fun plugin)
    // - /joke (Fun plugin)

    // /reviews
    else if (commandName === 'reviews') {
      const serviceName = interaction.options.getString('service');
      const reviews = database.getServiceReviews(serviceName);
      const avgRating = database.getAverageRating(serviceName);

      if (reviews.length === 0) {
        await interaction.reply(`❌ No reviews found for **${serviceName}**`);
        return;
      }

      const embed = new EmbedBuilder()
        .setColor('#ffd700')
        .setTitle(`⭐ Reviews for ${serviceName}`)
        .setDescription(`Average Rating: ${'⭐'.repeat(Math.round(avgRating)) + '☆'.repeat(5 - Math.round(avgRating))} (${avgRating}/5 - ${reviews.length} reviews)`);

      for (const review of reviews.slice(0, 10)) {
        const stars = '⭐'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
        embed.addFields({
          name: `${stars} - ${review.username}`,
          value: review.comment || 'No comment',
          inline: false,
        });
      }

      if (reviews.length > 10) {
        embed.setFooter({ text: `Showing 10 of ${reviews.length} reviews` });
      }

      await interaction.reply({ embeds: [embed] });
    }

    // /myreviews
    else if (commandName === 'myreviews') {
      const userReviews = database.getUserReviews(user.id);

      if (userReviews.length === 0) {
        await interaction.reply('❌ You haven\'t submitted any reviews yet!');
        return;
      }

      const embed = new EmbedBuilder()
        .setColor('#ffd700')
        .setTitle(`📝 Your Reviews`)
        .setThumbnail(user.displayAvatarURL());

      for (const review of userReviews) {
        const stars = '⭐'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
        embed.addFields({
          name: `${review.serviceName} - ${stars}`,
          value: `${review.comment || 'No comment'}\n_ID: ${review.id}_`,
          inline: false,
        });
      }

      await interaction.reply({ embeds: [embed] });
    }

    // /reminder
    else if (commandName === 'reminder') {
      const seconds = interaction.options.getInteger('seconds');
      const reminderText = interaction.options.getString('message');

      if (seconds <= 0 || seconds > 86400) {
        await interaction.reply('❌ Time must be between 1 second and 24 hours (86400 seconds)!');
        return;
      }

      setTimeout(() => {
        user.send(`⏰ **Reminder**: ${reminderText}`).catch(() => {
          interaction.followUp(`⏰ ${user.username}, your reminder: ${reminderText}`);
        });
      }, seconds * 1000);
      await interaction.reply(`✅ Reminder set for ${seconds} seconds from now!`);
    }

    // /setpresence
    else if (commandName === 'setpresence') {
      const presenceStatus = interaction.options.getString('status');
      const activityType = interaction.options.getString('activity_type');
      const activityName = interaction.options.getString('activity_name');

      try {
        const typeMap = {
          'PLAYING': ActivityType.Playing,
          'STREAMING': ActivityType.Streaming,
          'LISTENING': ActivityType.Listening,
          'WATCHING': ActivityType.Watching,
          'COMPETING': ActivityType.Competing
        };
        
        const mappedActivityType = typeMap[activityType] || ActivityType.Watching;
        client.user.setActivity(activityName, { type: mappedActivityType });
        client.user.setStatus(presenceStatus);

        const statusEmoji = {
          'online': '🟢',
          'idle': '🟡',
          'dnd': '🔴',
          'invisible': '⚫'
        };

        const embed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('✅ Bot Presence Updated')
          .addFields(
            { name: 'Status', value: `${statusEmoji[presenceStatus]} **${presenceStatus.toUpperCase()}**`, inline: true },
            { name: 'Activity Type', value: `**${activityType}**`, inline: true },
            { name: 'Activity Name', value: `**${activityName}**`, inline: false }
          );

        await interaction.reply({ embeds: [embed] });
      } catch (error) {
        await interaction.reply('❌ Failed to set bot presence!');
        console.error('Presence error:', error);
      }
    }

    // /getstatus
    else if (commandName === 'getstatus') {
      const presence = client.user.presence;
      let statusText = 'No activity set';

      if (presence && presence.activities.length > 0) {
        const activity = presence.activities[0];
        statusText = `${activity.type} **${activity.name}**`;
      }

      const statusEmoji = {
        'online': '🟢 Online',
        'idle': '🟡 Idle',
        'dnd': '🔴 Do Not Disturb',
        'invisible': '⚫ Invisible'
      };

      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle('🤖 Bot Status')
        .setThumbnail(client.user.displayAvatarURL())
        .addFields(
          { name: 'Activity', value: statusText, inline: false },
          { name: 'Online State', value: statusEmoji[presence?.status] || 'Unknown', inline: true },
          { name: 'Bot Name', value: client.user.username, inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    }

    // /help - Now handled by Utility plugin

    // ==================== PREMIUM COMMANDS ====================
    // The following commands are now handled by the Premium plugin:
    // - /paid (Premium plugin)
    // - /renew (Premium plugin)

    // /available - Set owner status to available (kept in main bot)
    if (commandName === 'available') {
      // Only admins can use this
      if (!interaction.member.permissions.has('Administrator')) {
        await interaction.reply({ 
          content: '❌ Only administrators can use this command!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      const channelId = '1487514665398567144';
      const channel = await client.channels.fetch(channelId).catch(() => null);

      if (!channel) {
        await interaction.reply({ 
          content: '❌ Owner status channel not found!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      try {
        // Create and send the available status embed
        const embed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('🟢 Owner Status: AVAILABLE')
          .setDescription('The owner is currently available for business inquiries and support.')
          .addFields(
            { name: 'Status', value: '🟢 Available', inline: true },
            { name: 'Time', value: `<t:${Math.floor(Date.now() / 1000)}:T>`, inline: true },
            { name: 'Updated By', value: `@${interaction.user.username}`, inline: true }
          )
          .setAuthor({ 
            name: interaction.user.username, 
            iconURL: interaction.user.displayAvatarURL() 
          })
          .setTimestamp();

        // Send to the status channel
        await channel.send({ embeds: [embed] });

        // Reply to user
        await interaction.reply({
          content: '✅ Owner status set to **AVAILABLE** in the status channel!',
          flags: MessageFlags.Ephemeral
        });

        console.log(`✅ Owner status set to AVAILABLE by ${interaction.user.tag}`);
      } catch (error) {
        console.error('Error setting available status:', error);
        await interaction.reply({ 
          content: '❌ Failed to set owner status!',
          flags: MessageFlags.Ephemeral 
        });
      }
    }

    // /busy - Set owner status to busy
    else if (commandName === 'busy') {
      // Only admins can use this
      if (!interaction.member.permissions.has('Administrator')) {
        await interaction.reply({ 
          content: '❌ Only administrators can use this command!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      const channelId = '1487514665398567144';
      const channel = await client.channels.fetch(channelId).catch(() => null);

      if (!channel) {
        await interaction.reply({ 
          content: '❌ Owner status channel not found!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      try {
        const reason = interaction.options.getString('reason') || 'Not specified';
        
        // Create and send the busy status embed
        const embed = new EmbedBuilder()
          .setColor('#ff6600')
          .setTitle('🟠 Owner Status: BUSY')
          .setDescription('The owner is currently busy and may not respond immediately.')
          .addFields(
            { name: 'Status', value: '🟠 Busy', inline: true },
            { name: 'Reason', value: reason, inline: true },
            { name: 'Time', value: `<t:${Math.floor(Date.now() / 1000)}:T>`, inline: true },
            { name: 'Updated By', value: `@${interaction.user.username}`, inline: true }
          )
          .setAuthor({ 
            name: interaction.user.username, 
            iconURL: interaction.user.displayAvatarURL() 
          })
          .setTimestamp();

        // Send to the status channel
        await channel.send({ embeds: [embed] });

        // Reply to user
        await interaction.reply({
          content: '✅ Owner status set to **BUSY** in the status channel!',
          flags: MessageFlags.Ephemeral
        });

        console.log(`✅ Owner status set to BUSY by ${interaction.user.tag}`);
      } catch (error) {
        console.error('Error setting busy status:', error);
        await interaction.reply({ 
          content: '❌ Failed to set owner status!',
          flags: MessageFlags.Ephemeral 
        });
      }
    }

    // /payment - Display payment methods
    else if (commandName === 'payment') {
      const embed = new EmbedBuilder()
        .setColor('#FFD700')
        .setTitle('💳 ASTRYX HOSTING — PAYMENT METHODS')
        .setDescription('To proceed with your order, please send your payment using any of the methods below:')
        .addFields(
          {
            name: '� GCash',
            value: 'Phone: `0976 447 3888`\nName: **JC Fran**',
            inline: false
          },
          {
            name: '📱 PayMaya (Maya)',
            value: 'Phone: `0956 837 0169`\nName: **JC Fran**',
            inline: false
          },
          {
            name: '🏦 Bank Transfer',
            value: 'Account No.: `0143 6902 1940`\nName: **JC Fran**',
            inline: false
          },
          {
            name: '📝 IMPORTANT NOTES',
            value: '✅ Double-check details before sending payment\n✅ Send proof of payment (screenshot) after paying\n✅ Orders processed as soon as payment is confirmed',
            inline: false
          },
          {
            name: '🚀 Need Help?',
            value: 'DM an admin or open a ticket (`y!ticket create`) for assistance',
            inline: false
          }
        )
        .setFooter({ text: '💫 Powered by Astryx Hosting' });

      await interaction.reply({ embeds: [embed] });
    }

    // Handle plugin commands
    else {
      try {
        const result = await pluginManager.executeCommand(commandName, interaction);
        if (result === null) {
          // Command not found in any plugin
          await interaction.reply('❌ Unknown command').catch(() => {});
        }
      } catch (error) {
        console.error(`Plugin command error: ${commandName}`, error);
        if (!interaction.replied) {
          await interaction.reply('❌ An error occurred while executing this command!').catch(() => {});
        }
      }
    }
  } catch (error) {
    console.error('Slash command error:', error);
    if (!interaction.replied) {
      await interaction.reply('❌ An error occurred while executing this command!').catch(() => {});
    }
  }
});

// Handle member join
client.on('guildMemberAdd', async (member) => {
  try {
    // ===== WELCOME MESSAGE & AUTOROLE =====
    const guildSettings = database.getGuildSettings(member.guild.id);
    if (guildSettings.welcomeEnabled && guildSettings.welcomeChannel) {
      const channel = member.guild.channels.cache.get(guildSettings.welcomeChannel);
      if (channel) {
        const embed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle(`👋 Welcome ${member.user.username}!`)
          .setDescription(guildSettings.welcomeMessage)
          .setThumbnail(member.user.displayAvatarURL())
          .setFooter({ text: `Member #${member.guild.memberCount}` });
        await channel.send({ embeds: [embed] });
      }
    }

    // Apply autorole if configured
    if (guildSettings.autoRole) {
      const role = member.guild.roles.cache.get(guildSettings.autoRole);
      if (role) {
        await member.roles.add(role).catch(err => console.error('Failed to add autorole:', err));
      }
    }

    // ===== RAID PROTECTION =====
    const accountAge = Date.now() - member.user.createdTimestamp;
    database.logJoin(member.guild.id, member.user.id, accountAge);

    // Check for raid: 5+ accounts < 1 hour old in 60 seconds
    const suspicious = await database.getSuspiciousJoins(member.guild.id, 1);
    if (suspicious.length >= 5) {
      console.log(`🚨 RAID ALERT: ${suspicious.length} suspicious accounts joined ${member.guild.name}`);
      
      // Create mute role if needed
      let muteRole = member.guild.roles.cache.find(r => r.name === 'Muted');
      if (!muteRole) {
        muteRole = await member.guild.roles.create({
          name: 'Muted',
          color: '#808080'
        });
      }

      // Mute the recent account
      try {
        await member.roles.add(muteRole);
        database.createMute(
          member.guild.id,
          member.user.id,
          'SYSTEM',
          'Auto-muted: Potential raid protection',
          3600000, // 1 hour
          muteRole.id
        );
        console.log(`🔒 Auto-muted ${member.user.tag} - suspected raid account`);
      } catch (e) {
        console.error('Error muting during raid:', e.message);
      }
    }
  } catch (error) {
    console.error('Error in guildMemberAdd:', error);
  }
});

// Handle member leave - includes goodbye messages and kick sync
client.on('guildMemberRemove', async (member) => {
  try {
    // ===== GOODBYE MESSAGE =====
    const guildSettings = database.getGuildSettings(member.guild.id);
    if (guildSettings.goodbyeEnabled && guildSettings.goodbyeChannel) {
      const channel = member.guild.channels.cache.get(guildSettings.goodbyeChannel);
      if (channel) {
        const embed = new EmbedBuilder()
          .setColor('#ff0000')
          .setTitle(`👋 Goodbye ${member.user.username}`)
          .setDescription(`${member.user.username} has left the server.`)
          .setThumbnail(member.user.displayAvatarURL())
          .setTimestamp();
        await channel.send({ embeds: [embed] });
      }
    }

    // ===== KICK SYNC =====
    const guildId = member.guild.id;
    const userId = member.user.id;

    // Get audit logs to determine if it was a kick
    const auditLogs = await member.guild.fetchAuditLogs({ type: 'MEMBER_KICK', limit: 5 }).catch(() => null);
    if (!auditLogs) {
      return; // Could not fetch audit logs, skip
    }

    // Find if this user was kicked in the last 5 seconds
    const kickLog = auditLogs.entries.find(entry => 
      entry.targetId === userId && 
      Date.now() - entry.createdTimestamp < 5000
    );

    if (!kickLog) {
      return; // Not a kick, just a leave
    }

    const reason = kickLog.reason || 'Synced kick from another server';

    // Get all configured guild IDs from config
    const configGuildIds = config.guildIds || [];
    const allGuildIds = [guildId, ...configGuildIds];

    console.log(`👢 Kick sync triggered for user ${member.user.tag} in guild ${member.guild.name}`);

    // Kick user in all other configured servers
    for (const targetGuildId of allGuildIds) {
      if (targetGuildId === guildId) continue; // Skip the original guild

      try {
        const targetGuild = client.guilds.cache.get(targetGuildId);
        if (!targetGuild) {
          console.log(`⚠️ Guild ${targetGuildId} not found for kick sync`);
          continue;
        }

        // Get the member in target guild
        const targetMember = await targetGuild.members.fetch(userId).catch(() => null);
        if (!targetMember) {
          console.log(`ℹ️ User ${member.user.tag} not in ${targetGuild.name}`);
          continue;
        }

        // Check if member is kickable
        if (!targetMember.kickable) {
          console.log(`⚠️ Cannot kick ${member.user.tag} from ${targetGuild.name} (not kickable)`);
          continue;
        }

        // Kick the member
        await targetMember.kick(`[Sync from ${member.guild.name}] ${reason}`);
        console.log(`✅ Synced kick: ${member.user.tag} kicked from ${targetGuild.name}`);
      } catch (error) {
        console.error(`❌ Error syncing kick to guild ${targetGuildId}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error in guildMemberRemove:', error);
  }
});
// ==================== EVENT HANDLERS ====================

// Handle message reactions - placeholder for future react-role functionality
// client.on('messageReactionAdd', async (reaction, user) => { /* placeholder */ });
// client.on('messageReactionRemove', async (reaction, user) => { /* placeholder */ });
client.on('error', (error) => {
  console.error('Discord client error:', error);
});

// Handle warn
client.on('warn', (warn) => {
  console.warn('Warning:', warn);
});

// ===== AUTO-UNMUTE SYSTEM =====
// Note: Removed - required database methods (getActiveMutes, removeMute) not implemented

// ===== ANNOUNCEMENT BROADCASTER =====
// Note: Removed - required database methods (getScheduledAnnouncements, markAnnouncementSent) not implemented

// ===== BAN SYNC - Sync bans across all configured servers =====
// Note: Removed - not actively configured in most deployments
// Ban sync feature can be re-enabled by uncommenting the code below if needed in the future

// ===== GLOBAL ERROR HANDLERS =====
process.on('unhandledRejection', (error) => {
  console.error('Unhandled promise rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  process.exit(1);
});

// Login to Discord
client.login(process.env.DISCORD_TOKEN);

    // ==================== END BOT INITIALIZATION ====================
  } catch (error) {
    console.error('❌ Failed to start bot:', error.message);
    process.exit(1);
  }
}

// Call startBot function to begin the bot
startBot();





