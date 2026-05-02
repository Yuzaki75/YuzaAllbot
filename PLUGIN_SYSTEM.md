# Plugin System Documentation

## Overview

The YuzaAllbot plugin system allows you to extend the bot with custom features without modifying the core `bot.js` file. Plugins are modular, self-contained packages that can add commands, event listeners, and other functionality.

## Plugin Structure

### File Location
All plugins must be placed in the `plugins/` directory at the root of your bot project.

```
YuzaAllbot/
├── bot.js
├── plugin.js              (base plugin class)
├── plugin-manager.js      (plugin manager)
└── plugins/
    ├── welcome.js         (example plugin)
    ├── fun.js             (example plugin)
    ├── plugin-manager.js  (management plugin)
    └── your-plugin.js     (your custom plugin)
```

## Creating a Plugin

### Basic Structure

Every plugin must extend the `Plugin` base class:

```javascript
const Plugin = require('../plugin');

class MyPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'MyPlugin';
    this.version = '1.0.0';
    this.description = 'Description of what your plugin does';
    this.author = 'Your Name';

    this.commands = [];  // Slash commands provided by this plugin
    this.events = {};     // Events this plugin listens to
  }

  async load() {
    // Called when plugin is loaded
    this.log('Plugin loaded!');
  }

  async unload() {
    // Called when plugin is unloaded
    this.log('Plugin unloaded!');
  }
}

module.exports = MyPlugin;
```

### Plugin Properties

- **name** (string): Display name of the plugin
- **version** (string): Semantic versioning (e.g., '1.0.0')
- **description** (string): What the plugin does
- **author** (string): Plugin author
- **enabled** (boolean): Whether the plugin is active (auto-managed)
- **commands** (array): Slash commands provided by this plugin
- **events** (object): Event listeners for Discord events

## Adding Slash Commands

To add slash commands to your plugin, define them in the `commands` array:

```javascript
const { SlashCommandBuilder } = require('discord.js');

class MyPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'MyPlugin';
    this.version = '1.0.0';
    this.description = 'My custom plugin';
    this.author = 'Me';

    this.commands = [
      {
        name: 'mycommand',
        data: new SlashCommandBuilder()
          .setName('mycommand')
          .setDescription('Does something cool')
          .addStringOption(option =>
            option.setName('input')
              .setDescription('Input text')
              .setRequired(true)
          ),
        execute: this.myCommand.bind(this),
      },
    ];
  }

  async myCommand(interaction) {
    const input = interaction.options.getString('input');
    await interaction.reply(`You said: ${input}`);
  }
}

module.exports = MyPlugin;
```

### Command Structure

Each command object must have:
- **name** (string): Lowercase command name (used internally)
- **data** (SlashCommandBuilder): Discord.js SlashCommandBuilder
- **execute** (function): Async function that handles the command

The `execute` function receives the interaction as its parameter.

## Adding Event Listeners

To listen to Discord events, add them to the `events` object:

```javascript
class MyPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'MyPlugin';
    this.version = '1.0.0';
    this.description = 'My custom plugin';
    this.author = 'Me';

    this.events = {
      messageCreate: this.onMessage,
      guildMemberAdd: this.onMemberJoin,
      ready: this.onReady,
    };
  }

  async onMessage(message) {
    if (message.author.bot) return;
    console.log(`Message: ${message.content}`);
  }

  async onMemberJoin(member) {
    console.log(`${member.user.tag} joined ${member.guild.name}`);
  }

  async onReady() {
    console.log('Bot is ready!');
  }
}

module.exports = MyPlugin;
```

Available events include:
- `ready` - Bot is ready
- `messageCreate` - Message sent
- `interactionCreate` - Interaction created
- `guildMemberAdd` - Member joined guild
- `guildMemberRemove` - Member left guild
- `guildCreate` - Bot joined guild
- `guildDelete` - Bot left guild
- And many more Discord.js events!

See [Discord.js documentation](https://discord.js.org/#/docs/discord.js/stable/class/Client) for all available events.

## Plugin Lifecycle Methods

### load()
Called when the plugin is loaded. Use this to initialize resources.

```javascript
async load() {
  this.log('Initializing...');
  // Initialize your plugin
}
```

### unload()
Called when the plugin is unloaded. Use this to clean up resources.

```javascript
async unload() {
  this.log('Cleaning up...');
  // Clean up resources
}
```

### reload()
Called when the plugin is reloaded. Default implementation unloads then loads.

## Helper Methods

The Plugin base class provides utility methods:

```javascript
// Logging with plugin prefix
this.log('This is a log message');       // [PluginName] This is a log message
this.warn('This is a warning');          // [PluginName] This is a warning
this.error('This is an error');          // [PluginName] This is an error

// Enable/disable the plugin
this.enable();
this.disable();
```

## Complete Example Plugin

Here's a complete example plugin with a command and an event listener:

```javascript
const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

class GreetingPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'Greeting';
    this.version = '1.0.0';
    this.description = 'Greeting commands and functionality';
    this.author = 'Me';

    this.commands = [
      {
        name: 'greet',
        data: new SlashCommandBuilder()
          .setName('greet')
          .setDescription('Greet someone')
          .addUserOption(option =>
            option.setName('user')
              .setDescription('User to greet')
              .setRequired(true)
          ),
        execute: this.greet.bind(this),
      },
    ];

    this.events = {
      guildMemberAdd: this.onMemberJoin,
    };
  }

  async load() {
    this.log('Greeting plugin loaded');
  }

  async unload() {
    this.log('Greeting plugin unloaded');
  }

  async greet(interaction) {
    const user = interaction.options.getUser('user');
    
    const embed = new EmbedBuilder()
      .setColor('#00FF00')
      .setTitle('👋 Greeting!')
      .setDescription(`Hello ${user.username}!`)
      .setThumbnail(user.displayAvatarURL({ dynamic: true }));

    await interaction.reply({ embeds: [embed] });
  }

  async onMemberJoin(member) {
    if (!this.enabled) return;
    
    this.log(`${member.user.tag} joined the server`);
    
    // Send a welcome message
    const channel = member.guild.systemChannel;
    if (channel) {
      const embed = new EmbedBuilder()
        .setColor('#0099FF')
        .setTitle('Welcome!')
        .setDescription(`Welcome to ${member.guild.name}, ${member.user}!`);
      
      await channel.send({ embeds: [embed] });
    }
  }
}

module.exports = GreetingPlugin;
```

## Using Plugin Manager Commands

Once your bot is running with the plugin system, you can manage plugins using slash commands:

### List all plugins
```
/plugins list
```

### Get plugin info
```
/plugins info <plugin>
```

### Enable a plugin
```
/plugins enable <plugin>
```

### Disable a plugin
```
/plugins disable <plugin>
```

**Note:** Plugin management commands require administrator permissions.

## Tips & Best Practices

1. **Always bind methods**: Use `.bind(this)` when passing methods as event handlers:
   ```javascript
   this.events = {
     messageCreate: this.onMessage.bind(this),
   };
   ```

2. **Check if enabled**: In event handlers, check if the plugin is enabled:
   ```javascript
   async onMessage(message) {
     if (!this.enabled) return;
     // Your code here
   }
   ```

3. **Use error handling**: Wrap your code in try-catch blocks:
   ```javascript
   async execute(interaction) {
     try {
       // Your code
     } catch (error) {
       this.error(`Command failed: ${error.message}`);
       await interaction.reply('❌ An error occurred');
     }
   }
   ```

4. **Test your plugins**: Always test plugins thoroughly before deploying

5. **Document your plugins**: Include comments and docstrings in your code

6. **Use config**: Access bot configuration via `this.config`

7. **Access Discord client**: Use `this.client` to access the Discord.js client

## Advanced: Accessing Plugin Manager

You can access the plugin manager from your plugin to interact with other plugins:

```javascript
async myMethod() {
  const pluginManager = this.client.pluginManager;
  
  // Get all plugins
  const plugins = pluginManager.getAllPlugins();
  
  // Get specific plugin
  const plugin = pluginManager.plugins.get('PluginName');
  
  // Execute a command
  const result = await pluginManager.executeCommand('commandName', args);
}
```

## Troubleshooting

### Plugin not loading
- Check file location (must be in `plugins/` directory)
- Verify file name matches class export
- Check console for error messages
- Ensure plugin extends the `Plugin` class

### Commands not showing
- Verify commands are in the `commands` array
- Ensure each command has `name`, `data`, and `execute`
- Check bot has permissions to register commands
- Restart bot after adding commands

### Event handlers not triggering
- Verify event is in the `events` object
- Make sure to use `.bind(this)` when assigning handlers
- Check plugin is enabled
- Verify event name is correct

## Support

For issues or questions about the plugin system, refer to the example plugins included with the bot.
