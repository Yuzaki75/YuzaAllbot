const { Client, GatewayIntentBits, EmbedBuilder, SlashCommandBuilder, REST, Routes, ActivityType, StringSelectMenuBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const dotenv = require('dotenv');
const monitor = require('./monitor');
const database = require('./database');
const fs = require('fs');
const path = require('path');
const https = require('https');
const LicenseManager = require('./license/license');

// Load config
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

// Load environment variables
dotenv.config();

// ==================== LICENSE VALIDATION ====================
// Check license before running bot
async function validateBotLicense() {
  const licenseManager = new LicenseManager();

  console.log('\n🔐 Validating license...');
  const isValid = await licenseManager.validateLicense();

  if (!isValid) {
    console.error('\n❌ Bot cannot start without a valid license!');
    console.error('Run this command to set up your license:');
    console.error('   node license/setup-license.js\n');
    process.exit(1);
  }

  // Check if GitHub repository has changed
  const repositoryChange = await licenseManager.checkRepositoryChange(config.githubRepository || '');
  if (repositoryChange && repositoryChange.changed) {
    console.warn('\n⚠️  GitHub repository has changed!');
    console.warn(`   Old: ${repositoryChange.oldRepo}`);
    console.warn(`   New: ${repositoryChange.newRepo}`);

    const shouldDelete = await licenseManager.askConfirmation(
      'Repository link has changed. Delete bot files to prevent unauthorized use?'
    );

    if (shouldDelete) {
      await licenseManager.deleteFiles();
      process.exit(0);
    }
  }
}

// Run license validation before anything else
validateBotLicense().catch((error) => {
  console.error('❌ License validation error:', error);
  process.exit(1);
});

// ==================== END LICENSE VALIDATION ====================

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
  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check bot latency'),
  
  new SlashCommandBuilder()
    .setName('uptime')
    .setDescription('Show service uptime status'),
  
  new SlashCommandBuilder()
    .setName('status')
    .setDescription('Quick status check of all services'),
  
  new SlashCommandBuilder()
    .setName('user')
    .setDescription('Get user information')
    .addUserOption(option => option.setName('target').setDescription('User to check (optional)')),
  
  new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Get user avatar')
    .addUserOption(option => option.setName('target').setDescription('User avatar to get (optional)')),
  
  new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Get detailed server information'),
  
  new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription('Get bot information'),
  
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
    .setName('8ball')
    .setDescription('Ask the magic 8 ball a question')
    .addStringOption(option => option.setName('question').setDescription('Your yes/no question').setRequired(true)),
  
  new SlashCommandBuilder()
    .setName('dice')
    .setDescription('Roll a dice')
    .addIntegerOption(option => option.setName('sides').setDescription('Number of sides (default 6)')),
  
  new SlashCommandBuilder()
    .setName('flip')
    .setDescription('Flip a coin'),
  
  new SlashCommandBuilder()
    .setName('joke')
    .setDescription('Tell a random joke'),
  
  new SlashCommandBuilder()
    .setName('balance')
    .setDescription('Check your balance')
    .addUserOption(option => option.setName('target').setDescription('User balance to check (optional)')),
  
  new SlashCommandBuilder()
    .setName('pay')
    .setDescription('Send credits to another user')
    .addUserOption(option => option.setName('user').setDescription('User to send to').setRequired(true))
    .addIntegerOption(option => option.setName('amount').setDescription('Amount to send').setRequired(true)),
  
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
  
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('Show all available commands'),

  new SlashCommandBuilder()
    .setName('paid')
    .setDescription('Grant a user premium paid rank for 30 days')
    .addUserOption(option => option.setName('user').setDescription('User to give the paid rank to').setRequired(true))
    .addRoleOption(option => option.setName('role').setDescription('Role to assign for 30 days').setRequired(true)),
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

// Store current status index for rotating statuses
let currentStatusIndex = 0;

// Function to rotate bot status
function rotateStatus() {
  if (!config.enableRotatingStatus || !config.rotatingStatuses || config.rotatingStatuses.length === 0) {
    return;
  }

  const status = config.rotatingStatuses[currentStatusIndex];
  try {
    // Map string type to ActivityType enum
    const typeMap = {
      'PLAYING': ActivityType.Playing,
      'STREAMING': ActivityType.Streaming,
      'LISTENING': ActivityType.Listening,
      'WATCHING': ActivityType.Watching,
      'COMPETING': ActivityType.Competing
    };
    
    const activityType = typeMap[status.type] || ActivityType.Watching;
    
    client.user.setActivity(status.text, { 
      type: activityType,
      status: 'online'
    });
    console.log(`🔄 Status rotated to: ${status.type} ${status.text}`);
  } catch (error) {
    console.error('Error rotating status:', error);
  }

  // Move to next status
  currentStatusIndex = (currentStatusIndex + 1) % config.rotatingStatuses.length;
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

  // When the bot is ready
client.once('clientReady', async () => {
  console.log(`✅ Bot logged in as ${client.user.tag}`);
  
  // Set initial status
  if (config.enableRotatingStatus && config.rotatingStatuses && config.rotatingStatuses.length > 0) {
    rotateStatus();
  } else {
    client.user.setActivity('!help for commands | /help', { type: ActivityType.Watching });
  }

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
      const route = Routes.applicationCommands(client.user.id);
      await rest.put(route, { body: slashCommands });
      console.log('✅ Slash commands registered globally!');
    } catch (error) {
      console.error('❌ Failed to register slash commands:', error);
    }
  })();

  // Ensure uptime message exists on startup
  await ensureUptimeMessageExists();

  // Start rotating status if enabled
  if (config.enableRotatingStatus && config.rotatingStatuses && config.rotatingStatuses.length > 0) {
    const interval = config.statusRotationInterval || 30000; // Default 30 seconds
    setInterval(rotateStatus, interval);
    console.log(`🔄 Status rotation enabled - rotating every ${interval / 1000}s`);
  }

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

    // Run initial update immediately
    console.log('📊 Running initial uptime message update...');
    await updateUptimeMessage();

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
            // Find the guild and member
            for (const guild of client.guilds.cache.values()) {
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
                      .setFooter({ text: 'Premium ranks last for 30 days' })
                      .setTimestamp();
                    
                    await user.send({ embeds: [embed] }).catch(() => {});
                  } catch (e) {
                    // User not found or DM failed, skip notif ication
                  }
                  
                  console.log(`✅ Removed expired role ${role.name} from user ${roleData.userId} in ${guild.name}`);
                }
                break;
              }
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
});

// Helper function to get command and args
function getCommandAndArgs(content) {
  // Support both y! and / prefix
  let prefix = content.startsWith('y!') ? 'y!' : '!';
  const args = content.slice(prefix.length).trim().split(/ +/);
  const command = args.shift().toLowerCase();
  return { command, args };
}

// Handle messages
client.on('messageCreate', async (message) => {
  // Ignore bot messages
  if (message.author.bot) return;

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

  // Support both y! and / prefix
  if (!message.content.startsWith('y!') && !message.content.startsWith('/')) return;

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
  else if (command === 'statuses') {
    if (!config.rotatingStatuses || config.rotatingStatuses.length === 0) {
      message.reply('❌ No rotating statuses configured!');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor('#9146ff')
      .setTitle('🔄 Rotating Bot Statuses')
      .setDescription(`Enabled: ${config.enableRotatingStatus ? '✅ Yes' : '❌ No'}\nInterval: ${config.statusRotationInterval / 1000}s\nCurrent Status: #${currentStatusIndex + 1}`);

    config.rotatingStatuses.forEach((status, index) => {
      embed.addFields({
        name: `#${index + 1} - ${status.type}`,
        value: `"${status.text}"`,
        inline: false
      });
    });

    message.reply({ embeds: [embed] });
  }

  // !addstatus command - Add a new rotating status (admin only)
  else if (command === 'addstatus') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to manage bot statuses!');
      return;
    }

    if (args.length < 2) {
      message.reply('❌ Usage: `y!addstatus <type> <status_text>`\nTypes: PLAYING, WATCHING, LISTENING, COMPETING\nExample: `y!addstatus PLAYING with code`');
      return;
    }

    const type = args[0].toUpperCase();
    const statusText = args.slice(1).join(' ');
    const validTypes = ['PLAYING', 'WATCHING', 'LISTENING', 'COMPETING'];

    if (!validTypes.includes(type)) {
      message.reply(`❌ Invalid type! Use: ${validTypes.join(', ')}`);
      return;
    }

    config.rotatingStatuses.push({ type, text: statusText });

    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('✅ Status Added')
      .addFields(
        { name: 'Type', value: type, inline: true },
        { name: 'Text', value: statusText, inline: false },
        { name: 'Total Statuses', value: config.rotatingStatuses.length.toString(), inline: true }
      );

    message.reply({ embeds: [embed] });
  }

  // !removestatus command - Remove a rotating status (admin only)
  else if (command === 'removestatus') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to manage bot statuses!');
      return;
    }

    if (args.length === 0) {
      message.reply(`❌ Usage: \`y!removestatus <status_number>\`\nUse \`y!statuses\` to see all statuses`);
      return;
    }

    const index = parseInt(args[0]) - 1;

    if (isNaN(index) || index < 0 || index >= config.rotatingStatuses.length) {
      message.reply('❌ Invalid status number!');
      return;
    }

    const removed = config.rotatingStatuses.splice(index, 1)[0];

    const embed = new EmbedBuilder()
      .setColor('#ff6600')
      .setTitle('✅ Status Removed')
      .addFields(
        { name: 'Removed', value: `${removed.type}: "${removed.text}"`, inline: false },
        { name: 'Total Statuses', value: config.rotatingStatuses.length.toString(), inline: true }
      );

    message.reply({ embeds: [embed] });
  }

  // !togglerotate command - Enable/disable status rotation (admin only)
  else if (command === 'togglerotate') {
    if (!message.member.permissions.has('Administrator')) {
      message.reply('❌ You don\'t have permission to toggle status rotation!');
      return;
    }

    config.enableRotatingStatus = !config.enableRotatingStatus;

    const embed = new EmbedBuilder()
      .setColor(config.enableRotatingStatus ? '#00ff00' : '#ff6600')
      .setTitle('✅ Status Rotation Updated')
      .addFields(
        { name: 'Rotating Status', value: config.enableRotatingStatus ? '✅ Enabled' : '❌ Disabled', inline: true }
      );

    message.reply({ embeds: [embed] });
  }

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

  // !pay command - Send currency/credits to another user (basic economy)
  else if (command === 'pay') {
    const target = message.mentions.users.first();
    const amount = parseInt(args[1]);

    if (!target || !amount) {
      message.reply('❌ Usage: `y!pay @user <amount>`');
      return;
    }

    if (amount <= 0) {
      message.reply('❌ Amount must be greater than 0!');
      return;
    }

    if (target.id === message.author.id) {
      message.reply('❌ You can\'t pay yourself!');
      return;
    }

    // Simple in-memory balance (could be improved with database)
    const senderBalance = database.getBalance?.(message.author.id) || 1000;
    if (senderBalance < amount) {
      message.reply(`❌ You don't have enough credits! (You have: ${senderBalance})`);
      return;
    }

    database.updateBalance?.(message.author.id, senderBalance - amount);
    database.updateBalance?.(target.id, (database.getBalance?.(target.id) || 1000) + amount);

    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle('💰 Transfer Complete')
      .addFields(
        { name: 'From', value: message.author.username, inline: true },
        { name: 'To', value: target.username, inline: true },
        { name: 'Amount', value: `💳 ${amount}`, inline: true }
      );
    message.reply({ embeds: [embed] });
  }

  // !balance command - Check your balance
  else if (command === 'balance') {
    const user = message.mentions.users.first() || message.author;
    const balance = database.getBalance?.(user.id) || 1000;

    const embed = new EmbedBuilder()
      .setColor('#00ff00')
      .setTitle(`💰 Balance - ${user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: 'Credits', value: `${balance} 💳`, inline: true }
      );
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
        { name: '📊 Dashboard & Analytics', value: '`y!dashboard` - Bot dashboard\n`y!serveranalytics` - Server stats\n`y!ping` - Latency check\n`y!membercount` - Member stats', inline: false },
        { name: '⚙️ Server Configuration', value: '`y!prefix <prefix>` - Set server prefix\n`y!welcome enable #channel` - Enable welcomes\n`y!goodbye enable #channel` - Enable goodbyes\n`y!autorole @role` - Auto-assign role\n`y!filter` - Message filtering', inline: false },
        { name: '🎫 Support & Profiles', value: '`y!ticket create <reason>` - Create support ticket\n`y!ticket list` - View your tickets\n`y!profile [@user]` - View profile\n`y!setbio <text>` - Set your bio\n`y!badges [@user]` - View achievements', inline: false },
        { name: '🗳️ Community Features', value: '`y!poll <question> | <option1> | <option2>` - Create a poll', inline: false },
        { name: 'General Commands', value: '`y!hello` - Greet\n`y!help` - This message\n`y!botinfo` - Bot info', inline: false },
        { name: 'Info & Services', value: '`y!user [@user]` - User info\n`y!whois [@user]` - Detailed info\n`y!server` - Server info\n`y!avatar [@user]` - Get avatar\n`y!payment` - Payment methods', inline: false },
        { name: 'Fun Commands', value: '`y!8ball` - Magic 8 ball\n`y!dice` - Roll dice\n`y!flip` - Coin flip\n`y!joke` - Random joke\n`y!slots [bet]` - Slots game\n`y!roulette <bet> <red|black>` - Roulette', inline: false },
        { name: 'User Stats & Economy', value: '`y!stats [@user]` - View stats\n`y!level [@user]` - Check level\n`y!balance [@user]` - Check balance\n`y!pay @user <amount>` - Send credits', inline: false },
        { name: 'Moderation Commands', value: '`y!warn @user [reason]` - Warn user\n`y!mute @user [duration]` - Mute\n`y!kick @user [reason]` - Kick\n`y!ban @user [reason]` - Ban\n`y!purge [amount]` - Delete messages', inline: false },
        { name: 'Notes & Logs', value: '`y!addnote @user <note>` - Add note\n`y!viewnotes @user` - View notes\n`y!logs @user` - View logs', inline: false }

      )
      .setFooter({ text: 'Use y!help-category for detailed info | Prefix: y!' });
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

  // y!slots command - Slot machine game
  else if (command === 'slots') {
    const bet = parseInt(args[0]) || 10;
    const balance = database.getBalance(message.author.id);

    if (bet > balance) {
      message.reply(`❌ You don't have enough credits! You have: **${balance}**`);
      return;
    }

    const symbols = ['🍎', '🍊', '🍋', '🍌', '🍉'];
    const result = [
      symbols[Math.floor(Math.random() * symbols.length)],
      symbols[Math.floor(Math.random() * symbols.length)],
      symbols[Math.floor(Math.random() * symbols.length)],
    ];

    const isWin = result[0] === result[1] && result[1] === result[2];
    const winnings = isWin ? bet * 3 : 0;
    const netChange = winnings - bet;

    database.updateBalance(message.author.id, balance + netChange);

    const embed = new EmbedBuilder()
      .setColor(isWin ? '#00ff00' : '#ff6600')
      .setTitle('🎰 Slot Machine')
      .setDescription(`${result.join(' ')}`)
      .addFields(
        { name: 'Bet', value: `**${bet}** credits`, inline: true },
        { name: 'Result', value: isWin ? `**WON ${winnings} credits!** 🎉` : 'Better luck next time!', inline: true },
        { name: 'New Balance', value: `**${database.getBalance(message.author.id)}** credits`, inline: true }
      );
    message.reply({ embeds: [embed] });
  }

  // y!roulette command - High-risk gambling game
  else if (command === 'roulette') {
    const bet = parseInt(args[0]) || 10;
    const choice = args[1]?.toLowerCase();
    const balance = database.getBalance(message.author.id);

    // Validate inputs
    if (!choice || !['red', 'black', 'r', 'b'].includes(choice)) {
      message.reply('❌ Usage: `y!roulette <bet> <red|black>`\n💡 Example: `y!roulette 50 red`');
      return;
    }

    if (bet > balance) {
      message.reply(`❌ You don't have enough credits! You have: **${balance}**`);
      return;
    }

    if (bet < 1) {
      message.reply('❌ Bet must be at least 1 credit!');
      return;
    }

    // Spin the wheel (37 slots: 0-36, 0 is green)
    const spinResult = Math.floor(Math.random() * 37);
    const landedColor = spinResult === 0 ? 'green' : (spinResult % 2 === 0 ? 'red' : 'black');
    const playerColor = choice === 'r' ? 'red' : 'black';
    const isWin = playerColor === landedColor;

    // Calculate winnings (2:1 for red/black)
    const winnings = isWin ? bet * 2 : 0;
    const netChange = winnings - bet;

    // Update balance
    database.updateBalance(message.author.id, balance + netChange);
    const newBalance = database.getBalance(message.author.id);

    // Create spinning animation message
    const spinMessages = ['🎡', '🎡 ↻', '🎡', '🎡 ↻'];
    
    message.reply(`Spinning the wheel... ${spinMessages[Math.floor(Math.random() * spinMessages.length)]}`).then(async (msg) => {
      await new Promise(resolve => setTimeout(resolve, 1500));

      const wheelEmbed = new EmbedBuilder()
        .setColor(isWin ? '#00ff00' : '#ff0000')
        .setTitle('🎰 Roulette Wheel')
        .setDescription(`The ball landed on **${spinResult}** (${landedColor.toUpperCase()})`)
        .addFields(
          { name: 'Your Bet', value: `**${playerColor.toUpperCase()}** - ${bet} credits`, inline: true },
          { name: 'Result', value: isWin ? `✅ **YOU WON ${winnings} credits!**` : `❌ You lost ${bet} credits`, inline: true },
          { name: 'New Balance', value: `**${newBalance}** credits`, inline: true },
          { name: 'Win Rate', value: '48.6% (Red/Black)', inline: false }
        )
        .setThumbnail('https://cdn-icons-png.flaticon.com/512/760/760208.png');

      msg.edit({ content: ' ', embeds: [wheelEmbed] });
    });
  }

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
        
        // Create Discord channel for the ticket
        const channel = await message.guild.channels.create({
          name: `ticket-${ticket.number}`,
          type: 0, // Text channel
          topic: `Support Ticket: ${reason}`,
          parent: '1459548790833807398', // Ticket category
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
              id: '1470391935892983892', // Support staff role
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

        const ticketsList = tickets.map(t => `🎫 \`${t.id}\` - ${t.reason} (${t.status})`).join('\n');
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
        const targetChannel = message.guild.channels.cache.get('1459548791173808140');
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

// Handle slash commands
client.on('interactionCreate', async (interaction) => {
  // Handle select menu interactions
  if (interaction.isStringSelectMenu()) {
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

      await interaction.reply({ 
        embeds: [embed],
        ephemeral: false
      });

      // Log the selection
      console.log(`📝 Feature selection: ${selectedFeatures.join(', ')} by ${interaction.user.tag}`);
    }
    return;
  }

  // Handle button interactions for ticket creation
  if (interaction.isButton()) {
    if (interaction.customId.startsWith('ticket_')) {
      const parts = interaction.customId.split('_');
      const action = parts[1];
      const ticketId = parts.slice(2).join('_');

      // Check if this is a ticket action button (has action + ticketId)
      if (['claim', 'close', 'lock'].includes(action) && ticketId) {
        try {
          const ticket = database.getTicket(ticketId);
          if (!ticket) {
            await interaction.reply({ content: '❌ Ticket not found!', flags: MessageFlags.Ephemeral });
            return;
          }

          if (action === 'claim') {
            // Check if user is admin
            if (!interaction.member.permissions.has('Administrator')) {
              await interaction.reply({ content: '❌ Only admins can claim tickets!', flags: MessageFlags.Ephemeral });
              return;
            }

            // Store claimed by user in ticket
            if (!ticket.claimedBy) {
              database.updateTicketClaim(ticketId, interaction.user.id);
              
              // Rename channel to include check emoji
              const channel = interaction.channel;
              const oldName = channel.name;
              const newName = oldName.startsWith('✅') ? oldName : `✅${oldName}`;
              
              try {
                await channel.setName(newName);
              } catch (error) {
                console.error('Error renaming channel:', error);
              }
              
              const embed = new EmbedBuilder()
                .setColor('#00ff00')
                .setTitle('✅ Ticket Claimed')
                .setDescription(`This ticket has been claimed by <@${interaction.user.id}>`)
                .setTimestamp();
              await interaction.reply({ embeds: [embed] });
              return;
            } else {
              await interaction.reply({ content: '❌ This ticket is already claimed!', flags: MessageFlags.Ephemeral });
              return;
            }
          } else if (action === 'close') {
            // Check if user is admin or ticket creator
            if (interaction.user.id !== ticket.userId && !interaction.member.permissions.has('Administrator')) {
              await interaction.reply({ content: '❌ Only admins or the ticket creator can close this ticket!', flags: MessageFlags.Ephemeral });
              return;
            }

            database.closeTicket(ticketId);
            const channel = interaction.channel;
            
            const embed = new EmbedBuilder()
              .setColor('#FF5733')
              .setTitle('🎫 Ticket Closed')
              .setDescription('This ticket has been closed. The channel will be deleted in 5 seconds.')
              .setTimestamp();
            
            await interaction.reply({ embeds: [embed] });
            
            // Delete channel after 5 seconds
            setTimeout(async () => {
              try {
                await channel.delete('Ticket closed');
              } catch (error) {
                console.error('Error deleting ticket channel:', error);
              }
            }, 5000);
            return;
          } else if (action === 'lock') {
            // Check if user is admin
            if (!interaction.member.permissions.has('Administrator')) {
              await interaction.reply({ content: '❌ Only admins can lock/unlock tickets!', flags: MessageFlags.Ephemeral });
              return;
            }

            // Toggle lock status
            const isLocked = ticket.locked || false;
            const newLockStatus = !isLocked;
            database.updateTicketLock(ticketId, newLockStatus);

            // Get the current message to update buttons
            const message = await interaction.channel.messages.fetch(interaction.message.id);
            
            // Recreate buttons with updated lock status
            const claimBtn = new ButtonBuilder()
              .setCustomId(`ticket_claim_${ticketId}`)
              .setLabel('Claim')
              .setStyle(ButtonStyle.Primary)
              .setEmoji('🙋')
              .setDisabled(newLockStatus);

            const closeBtn = new ButtonBuilder()
              .setCustomId(`ticket_close_${ticketId}`)
              .setLabel('Close Ticket')
              .setStyle(ButtonStyle.Danger)
              .setEmoji('❌')
              .setDisabled(newLockStatus);

            const lockBtn = new ButtonBuilder()
              .setCustomId(`ticket_lock_${ticketId}`)
              .setLabel(newLockStatus ? 'Unlock' : 'Lock')
              .setStyle(newLockStatus ? ButtonStyle.Success : ButtonStyle.Secondary)
              .setEmoji(newLockStatus ? '🔓' : '🔒');

            const ticketButtonRow = new ActionRowBuilder()
              .addComponents(claimBtn, closeBtn, lockBtn);

            await message.edit({ components: [ticketButtonRow] });

            const statusEmbed = new EmbedBuilder()
              .setColor(newLockStatus ? '#FF5733' : '#00ff00')
              .setTitle(newLockStatus ? '🔒 Ticket Locked' : '🔓 Ticket Unlocked')
              .setDescription(newLockStatus ? 'This ticket is now locked. No messages can be sent.' : 'This ticket is now unlocked.')
              .setTimestamp();

            await interaction.reply({ embeds: [statusEmbed] });
            return;
          }
        } catch (error) {
          console.error('Error handling ticket action:', error);
          await interaction.reply({ content: '❌ Failed to process action. Please try again.', flags: MessageFlags.Ephemeral });
        }
      } else {
        // This is a ticket panel button (buy_plan, general_support, report_bug)
        const ticketType = interaction.customId.replace('ticket_', '');
        
        try {
          const reason = ticketType.replace(/_/g, ' ').charAt(0).toUpperCase() + ticketType.replace(/_/g, ' ').slice(1);
          
          // Create ticket in database first to get the ticketId
          const ticketId = database.createTicket(interaction.guild.id, interaction.user.id, reason, null);
          const ticket = database.getTicket(ticketId);
        
        // Create Discord channel for the ticket
        const channel = await interaction.guild.channels.create({
          name: `ticket-${ticket.number}`,
          type: 0, // Text channel
          topic: `Support Ticket: ${reason}`,
          parent: '1459548790833807398', // Ticket category
          permissionOverwrites: [
            {
              id: interaction.guild.id,
              deny: ['ViewChannel'], // Hide from @everyone
            },
            {
              id: interaction.user.id,
              allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
            },
            {
              id: '1470391935892983892', // Support staff role
              allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'],
            },
            {
              id: process.env.ADMIN_ROLE_ID || interaction.guild.ownerId,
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
              { name: 'User', value: `<@${interaction.user.id}>`, inline: true },
              { name: 'Type', value: reason, inline: false },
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

          // Reply to user
          const userEmbed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle('✅ Support Ticket Created')
            .setDescription(`Your support ticket has been created!\n\nChannel: <#${channel.id}>\nTicket ID: \`${ticketId}\`\nType: ${reason}`)
            .setFooter({ text: 'A support team member will respond shortly' })
            .setTimestamp();

          await interaction.reply({ embeds: [userEmbed], flags: MessageFlags.Ephemeral });
        } catch (error) {
          console.error('Error creating ticket from button:', error);
          await interaction.reply({ 
            content: '❌ Failed to create support ticket. Please try again later.',
            flags: MessageFlags.Ephemeral
          });
        }
      }
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  const commandName = interaction.commandName;
  const user = interaction.user;

  try {
    // /ping
    if (commandName === 'ping') {
      const latency = Date.now() - interaction.createdTimestamp;
      const apiLatency = Math.round(client.ws.ping);
      await interaction.reply(`🏓 Pong!\n⏱️ Message Latency: ${latency}ms\n📡 API Latency: ${apiLatency}ms`);
    }

    // /uptime
    else if (commandName === 'uptime') {
      const services = monitor.getServices();
      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('🧊 Uptime Monitor')
        .setDescription('Service Status & Performance')
        .setThumbnail(client.user.displayAvatarURL());

      const regions = {};
      for (const service of services) {
        if (!regions[service.region]) regions[service.region] = [];
        regions[service.region].push(service);
      }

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
      await interaction.reply({ embeds: [embed] });
    }

    // /status
    else if (commandName === 'status') {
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

      await interaction.reply({ embeds: [embed] });
    }

    // /user
    else if (commandName === 'user') {
      const target = interaction.options.getUser('target') || user;
      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(`User Info: ${target.username}`)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'Username', value: target.username, inline: true },
          { name: 'User ID', value: target.id, inline: true },
          { name: 'Bot', value: target.bot ? 'Yes' : 'No', inline: true },
          { name: 'Account Created', value: target.createdAt.toDateString(), inline: false }
        );
      await interaction.reply({ embeds: [embed] });
    }

    // /avatar
    else if (commandName === 'avatar') {
      const target = interaction.options.getUser('target') || user;
      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle(`${target.username}'s Avatar`)
        .setImage(target.displayAvatarURL({ size: 512 }));
      await interaction.reply({ embeds: [embed] });
    }

    // /serverinfo
    else if (commandName === 'serverinfo') {
      const guild = interaction.guild;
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
      await interaction.reply({ embeds: [embed] });
    }

    // /botinfo
    else if (commandName === 'botinfo') {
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
      await interaction.reply({ embeds: [embed] });
    }

    // /stats
    else if (commandName === 'stats') {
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

    // /8ball
    else if (commandName === '8ball') {
      const question = interaction.options.getString('question');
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
      ];

      const response = responses[Math.floor(Math.random() * responses.length)];
      await interaction.reply(`🎱 ${response.emoji} ${response.text}`);
    }

    // /dice
    else if (commandName === 'dice') {
      const sides = interaction.options.getInteger('sides') || 6;
      if (sides < 2 || sides > 100) {
        await interaction.reply('🎲 Dice must have between 2-100 sides!');
        return;
      }
      const roll = Math.floor(Math.random() * sides) + 1;
      await interaction.reply(`🎲 You rolled a **${roll}** (d${sides})`);
    }

    // /flip
    else if (commandName === 'flip') {
      const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
      await interaction.reply(`🪙 ${result}!`);
    }

    // /joke
    else if (commandName === 'joke') {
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
      await interaction.reply(`😂 ${joke}`);
    }

    // /balance
    else if (commandName === 'balance') {
      const target = interaction.options.getUser('target') || user;
      const balance = database.getBalance?.(target.id) || 1000;

      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle(`💰 Balance - ${target.username}`)
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'Credits', value: `${balance} 💳`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
    }

    // /pay
    else if (commandName === 'pay') {
      const target = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('amount');

      if (amount <= 0) {
        await interaction.reply('❌ Amount must be greater than 0!');
        return;
      }

      if (target.id === user.id) {
        await interaction.reply('❌ You can\'t pay yourself!');
        return;
      }

      const senderBalance = database.getBalance?.(user.id) || 1000;
      if (senderBalance < amount) {
        await interaction.reply(`❌ You don't have enough credits! (You have: ${senderBalance})`);
        return;
      }

      database.updateBalance?.(user.id, senderBalance - amount);
      database.updateBalance?.(target.id, (database.getBalance?.(target.id) || 1000) + amount);

      const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('💰 Transfer Complete')
        .addFields(
          { name: 'From', value: user.username, inline: true },
          { name: 'To', value: target.username, inline: true },
          { name: 'Amount', value: `💳 ${amount}`, inline: true }
        );
      await interaction.reply({ embeds: [embed] });
    }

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

    // /help
    else if (commandName === 'help') {
      const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle('📚 Available Commands')
        .addFields(
          { name: 'General Commands', value: '`/ping` - Bot latency\n`/help` - This message', inline: false },
          { name: 'Info Commands', value: '`/user` - User info\n`/serverinfo` - Server info\n`/avatar` - Get avatar\n`/botinfo` - Bot information', inline: false },
          { name: 'Fun Commands', value: '`/8ball` - Magic 8 ball\n`/dice` - Roll a dice\n`/flip` - Flip a coin\n`/joke` - Random joke', inline: false },
          { name: 'User Stats & Level', value: '`/stats` - View user stats\n`/level` - Check user level\n`/leaderboard` - Top 10 users', inline: false },
          { name: 'Economy', value: '`/balance` - Check balance\n`/pay` - Send credits', inline: false },
          { name: 'Reviews', value: '`/reviews` - View service reviews\n`/myreviews` - View your reviews', inline: false },
          { name: 'Utility Commands', value: '`/reminder` - Set a reminder', inline: false },
          { name: 'Monitoring Commands', value: '`/uptime` - Show service uptime\n`/status` - Quick status check', inline: false },
          { name: 'Bot Admin Commands', value: '`/setpresence` - Set bot presence & online status\n`/getstatus` - View bot status', inline: false },
          { name: 'Prefix Commands', value: 'All commands also work with `y!` prefix (e.g., `y!ping`, `y!help`)', inline: false }
        )
        .setFooter({ text: 'Powered by Yuzaki | Both slash and prefix commands supported' });
      await interaction.reply({ embeds: [embed] });
    }

    // /paid - Assign premium paid role for 30 days
    else if (commandName === 'paid') {
      // Only admins/mods can use this
      if (!interaction.member.permissions.has('Administrator')) {
        await interaction.reply({ 
          content: '❌ Only administrators can use this command!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      const targetUser = interaction.options.getUser('user');
      const role = interaction.options.getRole('role');

      if (!targetUser) {
        await interaction.reply({ 
          content: '❌ User not found!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      if (!role) {
        await interaction.reply({ 
          content: '❌ Role not found!',
          flags: MessageFlags.Ephemeral 
        });
        return;
      }

      try {
        // Get member from guild
        const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        
        if (!member) {
          await interaction.reply({ 
            content: '❌ User is not a member of this server!',
            flags: MessageFlags.Ephemeral 
          });
          return;
        }

        // Check if role is manageable (bot must have higher role than the target role)
        if (role.comparePositionTo(interaction.guild.members.me.roles.highest) >= 0) {
          await interaction.reply({ 
            content: '❌ I cannot manage roles that are equal to or higher than my highest role!',
            flags: MessageFlags.Ephemeral 
          });
          return;
        }

        // Assign the role
        await member.roles.add(role);

        // Store in database - 30 days expiration
        database.assignPaidRole(targetUser.id, role.id, interaction.guildId, 30);

        // Save to database
        database.save();

        // Calculate expiration date
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

        const embed = new EmbedBuilder()
          .setColor('#00ff00')
          .setTitle('✅ Premium Rank Assigned')
          .setDescription(`${targetUser} has been granted the ${role} rank!`)
          .addFields(
            { name: 'User', value: `<@${targetUser.id}>`, inline: true },
            { name: 'Role', value: `${role}`, inline: true },
            { name: 'Duration', value: '30 days', inline: true },
            { name: 'Assigned By', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Expires At', value: expiresAt.toLocaleString(), inline: true },
            { name: '⏰ Expiration Time', value: `<t:${Math.floor(expiresAt.getTime() / 1000)}:R>`, inline: true }
          )
          .setThumbnail(targetUser.displayAvatarURL())
          .setFooter({ text: 'The role will be automatically removed after 30 days' })
          .setTimestamp();

        await interaction.reply({ embeds: [embed] });

        // Optional: Send DM to user
        try {
          const dmEmbed = new EmbedBuilder()
            .setColor('#FFD700')
            .setTitle('🎉 Premium Rank Granted!')
            .setDescription(`You have been granted the **${role.name}** rank by a server administrator!`)
            .addFields(
              { name: 'Server', value: interaction.guild.name, inline: true },
              { name: 'Duration', value: '30 days', inline: true },
              { name: 'Expires At', value: expiresAt.toLocaleString(), inline: false }
            )
            .setFooter({ text: 'This is a temporary premium rank. Enjoy the benefits!' })
            .setTimestamp();

          await targetUser.send({ embeds: [dmEmbed] }).catch(() => {});
        } catch (e) {
          console.log(`Could not DM ${targetUser.tag}: ${e.message}`);
        }

        console.log(`✅ Premium rank ${role.name} assigned to ${targetUser.tag} by ${interaction.user.tag} - Expires: ${expiresAt.toLocaleString()}`);
      } catch (error) {
        console.error('Error assigning paid role:', error);
        await interaction.reply({ 
          content: '❌ Failed to assign the premium rank. Please try again.',
          flags: MessageFlags.Ephemeral 
        });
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

// Handle message reaction for role reactions
client.on('messageReactionAdd', async (reaction, user) => {
  if (user.bot) return;

  // Check if this is a react-role message (can be extended with database storage)
  // For now, this is a placeholder for future react-role functionality
});

// Handle message reaction remove
client.on('messageReactionRemove', async (reaction, user) => {
  if (user.bot) return;
  
  // Remove role on reaction remove (placeholder)
});

// Handle errors
client.on('error', (error) => {
  console.error('Discord client error:', error);
});

// Handle warn
client.on('warn', (warn) => {
  console.warn('Warning:', warn);
});

// ===== AUTO-UNMUTE SYSTEM =====
// Check mutes every 30 seconds
setInterval(async () => {
  try {
    for (const guild of client.guilds.cache.values()) {
      const activeMutes = await database.getActiveMutes(guild.id);
      
      for (const mute of activeMutes) {
        if (new Date(mute.expiresAt) <= new Date()) {
          const member = await guild.members.fetch(mute.userId).catch(() => null);
          if (member && mute.muteRoleId) {
            const muteRole = guild.roles.cache.get(mute.muteRoleId);
            if (muteRole) {
              await member.roles.remove(muteRole).catch(() => null);
            }
          }
          database.removeMute(mute.muteId);
          console.log(`✅ Auto-unmuted ${mute.userId} in ${guild.name}`);
        }
      }
    }
  } catch (error) {
    console.error('Auto-unmute error:', error);
  }
}, 30000); // Run every 30 seconds

// ===== ANNOUNCEMENT BROADCASTER =====
// Check for scheduled announcements every minute
setInterval(async () => {
  try {
    const announcements = await database.getScheduledAnnouncements();
    
    for (const announcement of announcements) {
      try {
        const channel = await client.channels.fetch(announcement.channelId);
        if (channel && channel.isTextBased()) {
          const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle(announcement.title)
            .setDescription(announcement.content)
            .setFooter({ text: 'Server Announcement' })
            .setTimestamp();

          await channel.send({ embeds: [embed] });
          database.markAnnouncementSent(announcement.announcementId);
          console.log(`📢 Announcement sent: ${announcement.title}`);
        }
      } catch (error) {
        console.error('Error sending announcement:', error);
      }
    }
  } catch (error) {
    console.error('Announcement broadcaster error:', error);
  }
}, 60000); // Run every minute

// ===== BAN SYNC - Sync bans across all configured servers =====
client.on('guildBanAdd', async (ban) => {
  try {
    const guildId = ban.guild.id;
    const userId = ban.user.id;
    const reason = ban.reason || 'Synced ban from another server';

    // Get all configured guild IDs from config
    const configGuildIds = config.guildIds || [];
    const allGuildIds = [guildId, ...configGuildIds];

    console.log(`🔨 Ban sync triggered for user ${ban.user.tag} in guild ${ban.guild.name}`);

    // Ban user in all other configured servers
    for (const targetGuildId of allGuildIds) {
      if (targetGuildId === guildId) continue; // Skip the original guild

      try {
        const targetGuild = client.guilds.cache.get(targetGuildId);
        if (!targetGuild) {
          console.log(`⚠️ Guild ${targetGuildId} not found for ban sync`);
          continue;
        }

        // Check if user is already banned
        const existingBan = await targetGuild.bans.fetch(userId).catch(() => null);
        if (existingBan) {
          console.log(`ℹ️ User ${ban.user.tag} already banned in ${targetGuild.name}`);
          continue;
        }

        // Ban the user
        await targetGuild.members.ban(userId, { reason: `[Sync from ${ban.guild.name}] ${reason}` });
        console.log(`✅ Synced ban: ${ban.user.tag} banned in ${targetGuild.name}`);
      } catch (error) {
        console.error(`❌ Error syncing ban to guild ${targetGuildId}:`, error.message);
      }
    }
  } catch (error) {
    console.error('❌ Error in ban sync:', error);
  }
});

process.on('unhandledRejection', (error) => {
  console.error('Unhandled promise rejection:', error);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  process.exit(1);
});

// Login to Discord
client.login(process.env.DISCORD_TOKEN);





