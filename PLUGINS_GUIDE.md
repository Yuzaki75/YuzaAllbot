# Built-in Plugins Documentation

This document describes all the built-in plugins that come with YuzaAllbot.

## Included Plugins

### 1. **Ticket System** (`plugins/ticket.js`)

A comprehensive support ticket management system with multiple ticket types.

#### Features
- 🎫 Support ticket panel creation on bot startup
- 🐛 Bug report tickets
- 💰 Plan purchase tickets
- ❓ General support tickets
- ✅ Ticket claiming system
- ❌ Ticket closing with auto-deletion
- 📝 Modal forms for ticket submissions

#### Commands
No slash commands (uses buttons for interaction)

#### Events
- `ready` - Creates ticket panel on startup

#### Configuration Required
```json
{
  "ticketPanelChannelId": "YOUR_CHANNEL_ID",
  "ticketCategoryId": "YOUR_CATEGORY_ID",
  "supportStaffRoleId": "YOUR_STAFF_ROLE_ID"
}
```

#### Usage
1. Configure the channel IDs in `config.json`
2. Bot automatically creates the ticket panel on startup
3. Users click buttons to create tickets
4. Support staff receive ticket notifications

---

### 2. **User Info Plugin** (`plugins/userinfo.js`)

Provides detailed information about users, servers, and the bot.

#### Features
- 👤 User profile information (username, ID, creation date)
- 🎭 User avatar display and retrieval
- 📊 Server statistics (member count, roles, channels)
- 🤖 Bot information (uptime, server count, total users)

#### Commands
```
/user [target]          - Get user information
/avatar [target]        - Get user's avatar
/serverinfo             - Get server information
/botinfo                - Get bot information
```

#### Examples
```
/user @Username         - Get specific user info
/user                   - Get your own info
/avatar                 - Get your avatar
/serverinfo             - Display server stats
/botinfo                - Show bot statistics
```

---

### 3. **Utility Plugin** (`plugins/utility.js`)

Core utility commands for monitoring and help.

#### Features
- 🏓 Bot latency checking (message & API latency)
- 🧊 Service uptime monitoring with regional breakdown
- 📊 Quick status checks
- 📚 Interactive help command
- 🔧 System statistics

#### Commands
```
/ping                   - Check bot latency
/uptime                 - Show service uptime status
/status                 - Quick status check
/help                   - Show available commands
```

#### Examples
```
/ping                   - Returns message and API latency
/uptime                 - Shows all service status by region
/status                 - Quick overview of online services
/help                   - Display help with command count
```

#### Monitoring Requirements
- Requires `monitor.js` module
- Services must be configured in `config.json`

---

### 4. **Premium/Paid Role Plugin** (`plugins/premium.js`)

Manage premium memberships and paid roles.

#### Features
- 💳 Grant premium roles to users
- 🔄 Renew/extend paid memberships
- ⏱️ Automatic expiration tracking
- 📧 User notifications via DM
- 👮 Admin-only commands
- 📋 Database tracking

#### Commands
```
/paid <user> [role] [days]      - Grant premium role
/renew <user> [days]             - Extend premium membership
```

#### Parameters
- `user` - Target user (required)
- `role` - Specific role to assign (optional, uses default)
- `days` - Duration in days (1-365, default: 30)

#### Examples
```
/paid @User             - Grant 30-day premium with default role
/paid @User 60          - Grant 60-day premium
/paid @User @Role 90    - Grant specific role for 90 days
/renew @User            - Add 30 more days to existing premium
/renew @User 60         - Add 60 days
```

#### Configuration Required
```json
{
  "defaultPaidRoleId": "YOUR_ROLE_ID"
}
```

#### Admin Only
- Requires Administrator permission
- Both commands are admin-restricted

---

### 5. **Fun Plugin** (`plugins/fun.js`)

Entertainment and fun commands for users.

#### Features
- 🔮 Magic 8 ball responses
- 🎲 Dice rolling (customizable sides)
- 🪙 Coin flipping
- 😂 Random jokes
- 📊 Interactive embeds

#### Commands
```
/8ball <question>       - Ask the magic 8 ball
/dice [sides]           - Roll a dice (default 6)
/flip                   - Flip a coin
/joke                   - Get a random joke
```

#### Examples
```
/8ball Will it rain today?
/dice                   - Roll standard 6-sided dice
/dice 20                - Roll d20
/flip                   - Heads or Tails
/joke                   - Random joke
```

---

### 6. **Welcome Plugin** (`plugins/welcome.js`)

Automatic welcome messages and member join handling.

#### Features
- 👋 Welcome messages on member join
- 📊 Member count in welcome embed
- 🎉 Guild join notification
- 📝 Account age information

#### Events
- `guildMemberAdd` - Send welcome message
- `guildCreate` - Send guild join message

#### Configuration Required
```json
{
  "welcomeChannelId": "YOUR_CHANNEL_ID",
  "enableWelcomeMessages": true
}
```

#### Auto-Enabled
- Triggers automatically when configured
- No commands required

---

### 7. **Plugin Manager Plugin** (`plugins/plugin-manager.js`)

Manage and control all plugins from Discord.

#### Features
- 📦 List all loaded plugins
- ℹ️ View plugin information
- ✅ Enable/disable plugins
- 🔧 Runtime plugin management
- 👮 Admin controls

#### Commands
```
/plugins list                   - List all loaded plugins
/plugins info <plugin>          - Get plugin details
/plugins enable <plugin>        - Enable a plugin
/plugins disable <plugin>       - Disable a plugin
```

#### Examples
```
/plugins list                   - Show all 7+ plugins
/plugins info Fun               - Show Fun plugin details
/plugins enable Welcome         - Re-enable Welcome plugin
/plugins disable Ticket         - Disable Ticket system
```

#### Admin Only
- Requires Administrator permission
- All commands are admin-restricted

---

## Plugin Versions & Updates

| Plugin | Version | Status |
|--------|---------|--------|
| Ticket | 1.0.0 | ✅ Active |
| UserInfo | 1.0.0 | ✅ Active |
| Utility | 1.0.0 | ✅ Active |
| Premium | 1.0.0 | ✅ Active |
| Fun | 1.0.0 | ✅ Active |
| Welcome | 1.0.0 | ✅ Active |
| PluginManager | 1.0.0 | ✅ Active |

## Total Commands by Plugin

```
Ticket System:      4 button interactions
UserInfo:           4 slash commands
Utility:            4 slash commands
Premium:            2 slash commands
Fun:                4 slash commands
Welcome:            2 event handlers
PluginManager:      4 slash commands (admin)

TOTAL:              ~20+ slash commands
```

## Configuration Summary

### Essential Configuration

```json
{
  "ticketCategoryId": "REQUIRED - Ticket system",
  "ticketPanelChannelId": "REQUIRED - Ticket panel",
  "supportStaffRoleId": "OPTIONAL - Ticket staff",
  "welcomeChannelId": "OPTIONAL - Welcome messages",
  "defaultPaidRoleId": "REQUIRED - Premium roles",
  "powered_by": "OPTIONAL - Display name"
}
```

### Optional Configuration

- `enableWelcomeMessages` - Enable/disable welcome plugin
- `defaultStatus` - Default bot status text
- `checkInterval` - Monitor check interval (uptime)

## Best Practices

1. **Configure All IDs** - Set up all required IDs before using plugins
2. **Test Commands** - Test each command before going live
3. **Backup Database** - Regular backups for ticket and premium data
4. **Set Permissions** - Ensure staff have necessary roles for ticket management
5. **Monitor Logs** - Check console for plugin initialization messages

## Troubleshooting

### Ticket Panel Not Appearing
- ✅ Check `ticketPanelChannelId` is correct
- ✅ Check `ticketCategoryId` is correct
- ✅ Ensure bot has channel permissions
- ✅ Restart bot

### Commands Not Working
- ✅ Verify command is from an active plugin (`/plugins list`)
- ✅ Check permissions (some are admin-only)
- ✅ Ensure bot has permission to send messages
- ✅ Restart bot to re-register commands

### Database Errors
- ✅ Check database.js is properly initialized
- ✅ Ensure data/ directory exists
- ✅ Verify database permissions

## Future Plugin Ideas

Potential plugins to create:

- 📊 User statistics & leaderboards
- 🎮 Game commands (trivia, hangman, etc.)
- 📰 News feeds & RSS
- 🎵 Music player
- 📢 Announcements system
- 🛡️ Anti-spam & moderation
- 💬 Custom commands
- 🏪 Shop & items system

## Support

For issues with built-in plugins:
1. Check the [PLUGIN_SYSTEM.md](PLUGIN_SYSTEM.md) for API details
2. Review the plugin source code
3. Check console logs for error messages
4. Ensure all configuration is correct

## License

All built-in plugins are part of YuzaAllbot and follow the same license terms.
