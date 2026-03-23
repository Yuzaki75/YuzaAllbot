# Simple Discord Bot

A Discord bot built with discord.js with fun and utility commands.

## Setup Instructions

1. **Create a Discord Application**
   - Go to [Discord Developer Portal](https://discord.com/developers/applications)
   - Click "New Application"
   - Go to "Bot" tab and click "Add Bot"
   - Copy the bot token

2. **Configure the Bot**
   - Copy `.env.example` to `.env`
   - Replace `YOUR_BOT_TOKEN` with your actual bot token

3. **Install Dependencies**
   ```bash
   npm install
   ```

4. **Run the Bot**
   ```bash
   npm start
   ```

## Commands

All commands work with both `!` and `/` prefix.

### General Commands
- `!ping` or `/ping` - Shows bot and API latency
- `!hello` or `/hello` - Greet you
- `!help` or `/help` - Shows all available commands

### Info Commands
- `!user [@user]` - Get user information
- `!server` - Get server information
- `!avatar [@user]` - Get user's avatar

### Fun Commands
- `!8ball <question>` - Ask magic 8 ball a yes/no question
- `!dice [sides]` - Roll a dice (default 6 sides, max 100)
- `!flip` - Flip a coin (Heads or Tails)

### Utility Commands
- `!say <text>` - Make the bot say something
- `!stats [@user]` - View user stats (messages, commands, warnings)
- `!botinfo` - Get bot information (servers, uptime, ping)

### Review Commands
- `!review <service> <rating 1-5> <comment>` - Submit a review for a service
- `!reviews <service>` - View all reviews for a service with average rating
- `!myreviews` - View all your submitted reviews
- `!deletereview <id>` - Delete one of your reviews by ID

### Monitoring Commands
- `!uptime` - Show detailed service uptime status with ping times and uptime percentages
- `!status` - Quick system status check

### Admin Commands (requires permissions)
- `!kick @user [reason]` - Kick a user from the server
- `!ban @user [reason]` - Ban a user from the server
- `!warn @user [reason]` - Warn a user
- `!mute @user [duration]` - Mute a user (duration in ms, default 60000ms)
- `!unmute @user` - Unmute a user
- `!purge [amount]` - Delete up to 100 messages (default 10)

### Bot Admin Commands (requires Administrator)
- `!botstatus <type> <status>` - Set bot's activity status (PLAYING, WATCHING, LISTENING, COMPETING)
- `!getstatus` - View current bot status

## Features

- **Welcome Messages** - Greets new members (configurable channel)
- **Spam Detection** - Automatically warns and mutes spam users
- **User Stats** - Track messages sent, commands used, and warnings
- **Uptime Monitoring** - Real-time server/service status monitoring with auto-updates
- **Moderation Tools** - Kick, ban, warn, mute, and message purge commands
- **Admin Commands** - Full moderation toolkit with permission checks

## Configuration

Edit `config.json` to customize:
- `welcomeChannelId` - Channel for welcome messages
- `autoUpdateChannelId` - Channel for automatic uptime updates
- `enableWelcomeMessages` - Toggle welcome messages (true/false)
- `enableSpamDetection` - Toggle spam detection (true/false)
- `spamWarningThreshold` - Messages allowed before warning (default 5)
- `spamTimeWindow` - Time window for spam detection in ms (default 5000)
- `services` - Add/remove services to monitor

## Invite the Bot

To invite your bot to a server:
1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Select your application
3. Go to "OAuth2" → "URL Generator"
4. Select scopes: `bot`
5. Select permissions: 
   - `Send Messages`
   - `Kick Members`
   - `Ban Members`
   - `Embed Links`
   - `Read Messages`
6. Copy the generated URL and open it in your browser

## Notes

- Make sure the bot has proper permissions in your Discord server
- The bot requires a `.env` file with your `DISCORD_TOKEN`
- Never commit the `.env` file to version control
- Admin commands require the user to have the proper Discord permissions
