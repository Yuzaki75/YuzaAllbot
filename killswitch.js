const { PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require('discord.js');

class KillSwitch {
  constructor(client, config) {
    this.client = client;
    this.config = config || {};
    this.enabled = false;
  }

  registerCommand(client, prefix) {
    client.on('messageCreate', async (message) => {
      if (!message.guild || message.author.bot) return;
      if (!message.member.permissions.has(PermissionFlagsBits.Administrator)) return;

      const commandPrefix = prefix || '!';
      const content = message.content.trim().toLowerCase();
      if (content !== `${commandPrefix}killswitch on` && content !== `${commandPrefix}killswitch off`) {
        return;
      }

      this.enabled = content.endsWith(' on');
      await message.reply(`KillSwitch ${this.enabled ? 'enabled' : 'disabled'}.`);
    });
  }

  registerSlashCommands() {
    return [
      new SlashCommandBuilder()
        .setName('killswitch')
        .setDescription('Enable or disable the bot kill switch')
        .addStringOption((option) =>
          option
            .setName('state')
            .setDescription('Turn kill switch on or off')
            .setRequired(true)
            .addChoices(
              { name: 'on', value: 'on' },
              { name: 'off', value: 'off' }
            )
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    ];
  }

  async handleSlashCommand(interaction) {
    if (interaction.commandName !== 'killswitch') return false;

    const state = interaction.options.getString('state', true);
    this.enabled = state === 'on';

    await interaction.reply({
      content: `KillSwitch ${this.enabled ? 'enabled' : 'disabled'}.`,
      flags: MessageFlags.Ephemeral
    });

    return true;
  }
}

module.exports = KillSwitch;
