# Plugin System Setup Guide

## Overview

Your bot now has a fully functional **plugin system** that allows you to extend functionality without modifying the core `bot.js` file. Plugins are modular, reusable pieces of code that can add commands and respond to Discord events.

## Quick Start

### 1. Understand the Structure

```
YuzaAllbot/
├── plugin.js              ← Base class for all plugins
├── plugin-manager.js      ← Loads and manages plugins
├── plugins/               ← All plugins go here
│   ├── welcome.js        ✅ (Included)
│   ├── fun.js            ✅ (Included)
│   ├── plugin-manager.js ✅ (Included)
│   ├── template.js       ✅ (Example template)
│   └── your-plugin.js    ← Your custom plugins
```

### 2. Create Your First Plugin

Copy [plugins/template.js](plugins/template.js) and customize it:

```bash
# Copy the template
cp plugins/template.js plugins/my-feature.js
```

Edit `plugins/my-feature.js`:

```javascript
const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

class MyFeaturePlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'MyFeature';
    this.version = '1.0.0';
    this.description = 'My awesome feature';
    this.author = 'Your Name';

    this.commands = [
      {
        name: 'mycommand',
        data: new SlashCommandBuilder()
          .setName('mycommand')
          .setDescription('Does something awesome'),
        execute: this.myCommand.bind(this),
      },
    ];

    this.events = {
      messageCreate: this.onMessage,
    };
  }

  async load() {
    this.log('My feature is ready!');
  }

  async myCommand(interaction) {
    await interaction.reply('Hello from my plugin!');
  }

  async onMessage(message) {
    if (!this.enabled) return;
    if (message.author.bot) return;
    
    this.log(`Got message: ${message.content}`);
  }
}

module.exports = MyFeaturePlugin;
```

### 3. Restart the Bot

The plugin system will automatically:
- Load all plugins from the `plugins/` directory
- Register all slash commands
- Set up all event listeners

```bash
node bot.js
```

You should see output like:
```
📦 Loading 5 plugin(s)...

✅ Plugin loaded: Welcome v1.0.0
✅ Plugin loaded: Fun v1.0.0
✅ Plugin loaded: PluginManager v1.0.0
✅ Plugin loaded: MyFeature v1.0.0
✅ Plugin Manager initialized
✅ Slash commands registered globally! (10+ total commands)
✅ Plugin events registered (5+ event types)
```

### 4. Test Your Plugin

In Discord, use `/mycommand` to test your new command!

## Managing Plugins

### Via Slash Commands

Once loaded, use these admin commands to manage plugins:

```
/plugins list           - Show all loaded plugins
/plugins info <name>    - Get plugin details
/plugins enable <name>  - Enable a plugin
/plugins disable <name> - Disable a plugin
```

### Example Output

```
/plugins list
```

Shows:
- ✅ Welcome v1.0.0
- ✅ Fun v1.0.0
- ✅ PluginManager v1.0.0
- ✅ MyFeature v1.0.0

## Plugin API Reference

### Basic Structure

Every plugin extends `Plugin` and requires:

```javascript
class MyPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);
    
    // Required metadata
    this.name = 'MyPlugin';
    this.version = '1.0.0';
    this.description = 'What it does';
    this.author = 'Author name';
    
    // Optional: commands and events
    this.commands = [];
    this.events = {};
  }
}
```

### Properties

- **name** - Display name of plugin
- **version** - Semantic version (e.g., '1.0.0')
- **description** - What the plugin does
- **author** - Your name
- **enabled** - Boolean, auto-managed by system
- **commands** - Array of slash commands
- **events** - Object of event handlers
- **client** - Discord.js client instance
- **config** - Bot configuration object

### Lifecycle Methods

```javascript
async load() {
  // Called when plugin loads
  this.log('Loading...');
}

async unload() {
  // Called when plugin unloads
  this.log('Cleaning up...');
}

async reload() {
  // Called when plugin reloads (default: unload + load)
}
```

### Helper Methods

```javascript
// Logging
this.log('Message');      // [PluginName] Message
this.warn('Warning');     // [PluginName] Warning
this.error('Error');      // [PluginName] Error

// Enable/Disable
this.enable();
this.disable();
```

## Creating Commands

### Slash Command Structure

```javascript
this.commands = [
  {
    name: 'commandname',
    data: new SlashCommandBuilder()
      .setName('commandname')
      .setDescription('What it does')
      .addStringOption(opt => 
        opt.setName('text')
          .setDescription('Some text')
          .setRequired(true)
      ),
    execute: this.handleCommand.bind(this),
  },
];

async handleCommand(interaction) {
  const text = interaction.options.getString('text');
  await interaction.reply(`You said: ${text}`);
}
```

### Command Tips

- Always use `.bind(this)` when assigning methods
- Use `interaction.options.get*()` methods to get parameters
- Always await `interaction.reply()` or `interaction.deferReply()`
- Handle errors gracefully

## Adding Event Listeners

### Event Structure

```javascript
this.events = {
  messageCreate: this.onMessage,
  guildMemberAdd: this.onMemberJoin,
  interactionCreate: this.onInteraction,
};

async onMessage(message) {
  if (!this.enabled) return;
  if (message.author.bot) return;
  
  this.log(`Got message: ${message.content}`);
}

async onMemberJoin(member) {
  if (!this.enabled) return;
  
  this.log(`${member.user.tag} joined`);
}
```

### Important Notes

- Always check `if (!this.enabled) return;` at the start
- Event handlers must be async
- Don't add `.bind(this)` in the events object, it's auto-bound

### Available Events

See [Discord.js Events](https://discord.js.org/#/docs/discord.js/stable/class/Client) for complete list:

- `ready` - Bot connected
- `messageCreate` - Message sent
- `messageDelete` - Message deleted
- `guildCreate` - Bot joined guild
- `guildDelete` - Bot left guild
- `guildMemberAdd` - Member joined
- `guildMemberRemove` - Member left
- `interactionCreate` - Interaction received
- `reactionAdd` - Reaction added
- And many more...

## Complete Example Plugin

See [plugins/fun.js](plugins/fun.js) for a complete example with:
- Multiple slash commands
- Different command types (options, subcommands)
- Error handling
- Embed responses

## Accessing Plugin Manager

From within a plugin, access the manager:

```javascript
async myCommand(interaction) {
  const pluginManager = this.client.pluginManager;
  
  // Get all plugins
  const plugins = pluginManager.getAllPlugins();
  
  // Get plugin info
  const info = pluginManager.getPluginInfo('PluginName');
  
  // Execute a command
  const result = await pluginManager.executeCommand('commandname', arg1, arg2);
}
```

## Best Practices

1. **Always bind methods** when assigning to events/commands
2. **Check enabled status** in event handlers
3. **Use error handling** with try-catch blocks
4. **Log messages** for debugging
5. **Follow naming conventions**:
   - Plugin files: `lowercase-name.js`
   - Class names: `PascalCasePlugin`
   - Command names: `commandname` (lowercase)
6. **Test thoroughly** before deploying
7. **Document your plugins** with comments
8. **Use config** for customization

## Troubleshooting

### Plugin not loading

Check the console output:
```
❌ Failed to load plugin myfeature.js: [error message]
```

**Common issues:**
- File not in `plugins/` directory
- Plugin doesn't extend `Plugin` class
- Syntax error in the file
- Missing `module.exports = PluginClass`

### Commands not showing

- Restart the bot (required to register new commands)
- Check command name is lowercase
- Verify command is in the `commands` array
- Check bot has permission to create commands in Discord

### Events not firing

- Verify event name is correct (check Discord.js docs)
- Check plugin is enabled (`/plugins list`)
- Ensure bot has required intents (check `bot.js`)
- Don't forget to check `if (!this.enabled) return;`

## Examples Included

The following example plugins are included:

1. **welcome.js** - Send welcome messages on member join
2. **fun.js** - Fun commands (8ball, dice, jokes, etc.)
3. **plugin-manager.js** - Manage plugins via commands
4. **template.js** - Template to create your own

## Next Steps

1. Copy `plugins/template.js` to create your first plugin
2. Read the full [PLUGIN_SYSTEM.md](PLUGIN_SYSTEM.md) documentation
3. Study the example plugins (welcome.js, fun.js)
4. Create your custom features!

## Support

For detailed API documentation, see [PLUGIN_SYSTEM.md](PLUGIN_SYSTEM.md)
