const { EmbedBuilder, SlashCommandBuilder } = require('discord.js');

module.exports = {
  name: 'userinfo',
  slashCommands: [
    new SlashCommandBuilder()
      .setName('user')
      .setDescription('Show information about a user')
      .addUserOption((option) => option.setName('target').setDescription('User to inspect')),
    new SlashCommandBuilder()
      .setName('avatar')
      .setDescription('Show avatar for a user')
      .addUserOption((option) => option.setName('target').setDescription('User to inspect')),
    new SlashCommandBuilder().setName('serverinfo').setDescription('Show server information'),
    new SlashCommandBuilder().setName('botinfo').setDescription('Show bot information')
  ],
  commands: {
    async user(interaction) {
      const target = interaction.options.getUser('target') || interaction.user;
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);

      const embed = new EmbedBuilder()
        .setColor('#6c5ce7')
        .setTitle('User Information')
        .setThumbnail(target.displayAvatarURL())
        .addFields(
          { name: 'Username', value: `${target.tag}`, inline: true },
          { name: 'User ID', value: target.id, inline: true },
          { name: 'Account Created', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>`, inline: true },
          { name: 'Joined Server', value: member ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Unknown', inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    },

    async avatar(interaction) {
      const target = interaction.options.getUser('target') || interaction.user;
      const embed = new EmbedBuilder()
        .setColor('#00cec9')
        .setTitle(`${target.username}'s Avatar`)
        .setImage(target.displayAvatarURL({ size: 1024 }));

      await interaction.reply({ embeds: [embed] });
    },

    async serverinfo(interaction) {
      const guild = interaction.guild;
      const embed = new EmbedBuilder()
        .setColor('#fdcb6e')
        .setTitle('Server Information')
        .addFields(
          { name: 'Name', value: guild.name, inline: true },
          { name: 'Server ID', value: guild.id, inline: true },
          { name: 'Members', value: String(guild.memberCount), inline: true }
        )
        .setThumbnail(guild.iconURL());

      await interaction.reply({ embeds: [embed] });
    },

    async botinfo(interaction) {
      const client = interaction.client;
      const embed = new EmbedBuilder()
        .setColor('#e17055')
        .setTitle('Bot Information')
        .addFields(
          { name: 'Bot', value: client.user.tag, inline: true },
          { name: 'Servers', value: String(client.guilds.cache.size), inline: true },
          { name: 'Ping', value: `${client.ws.ping}ms`, inline: true }
        );

      await interaction.reply({ embeds: [embed] });
    }
  }
};
