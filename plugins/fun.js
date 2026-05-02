const Plugin = require('../plugin');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

/**
 * Fun Plugin - Fun commands like 8ball, dice, etc.
 * This plugin demonstrates how to create slash commands
 */
class FunPlugin extends Plugin {
  constructor(client, config) {
    super(client, config);

    this.name = 'Fun';
    this.version = '1.0.0';
    this.description = 'Fun and entertainment commands';
    this.author = 'YuzaAllbot';

    // Define commands this plugin provides
    this.commands = [
      {
        name: '8ball',
        data: new SlashCommandBuilder()
          .setName('8ball')
          .setDescription('Ask the magic 8 ball a question')
          .addStringOption(option => 
            option.setName('question')
              .setDescription('Your yes/no question')
              .setRequired(true)
          ),
        execute: this.eightBall.bind(this),
      },
      {
        name: 'dice',
        data: new SlashCommandBuilder()
          .setName('dice')
          .setDescription('Roll a dice')
          .addIntegerOption(option => 
            option.setName('sides')
              .setDescription('Number of sides (default 6)')
          ),
        execute: this.rollDice.bind(this),
      },
      {
        name: 'flip',
        data: new SlashCommandBuilder()
          .setName('flip')
          .setDescription('Flip a coin'),
        execute: this.flipCoin.bind(this),
      },
      {
        name: 'joke',
        data: new SlashCommandBuilder()
          .setName('joke')
          .setDescription('Tell a random joke'),
        execute: this.tellJoke.bind(this),
      },
    ];
  }

  async load() {
    this.log('Fun plugin loaded with 4 commands');
  }

  async unload() {
    this.log('Fun plugin unloaded');
  }

  /**
   * 8 Ball command
   */
  async eightBall(interaction) {
    const responses = [
      'Yes!', 'No', 'Maybe', 'Definitely', 'Not likely',
      'Ask again later', 'Don\'t count on it', 'Absolutely',
      'Very doubtful', 'Signs point to yes', 'Better not tell you now',
      'My sources say no', 'Outlook good', 'Cannot predict now',
    ];

    const response = responses[Math.floor(Math.random() * responses.length)];
    const question = interaction.options.getString('question');

    const embed = new EmbedBuilder()
      .setColor('#FFD700')
      .setTitle('🔮 Magic 8 Ball')
      .addFields(
        { name: 'Question', value: question },
        { name: 'Answer', value: response }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }

  /**
   * Dice roll command
   */
  async rollDice(interaction) {
    const sides = interaction.options.getInteger('sides') || 6;

    if (sides < 2 || sides > 1000) {
      return interaction.reply('Dice must have between 2 and 1000 sides!');
    }

    const roll = Math.floor(Math.random() * sides) + 1;

    const embed = new EmbedBuilder()
      .setColor('#00FF00')
      .setTitle('🎲 Dice Roll')
      .addFields(
        { name: 'Sides', value: `${sides}`, inline: true },
        { name: 'Result', value: `${roll}`, inline: true }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }

  /**
   * Flip coin command
   */
  async flipCoin(interaction) {
    const result = Math.random() > 0.5 ? 'Heads' : 'Tails';

    const embed = new EmbedBuilder()
      .setColor('#C0C0C0')
      .setTitle('🪙 Coin Flip')
      .addFields(
        { name: 'Result', value: result }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }

  /**
   * Joke command
   */
  async tellJoke(interaction) {
    const jokes = [
      { setup: 'Why did the scarecrow win an award?', punchline: 'He was outstanding in his field!' },
      { setup: 'Why don\'t scientists trust atoms?', punchline: 'Because they make up everything!' },
      { setup: 'What do you call a fake noodle?', punchline: 'An impasta!' },
      { setup: 'Why did the coffee file a police report?', punchline: 'It got mugged!' },
      { setup: 'What do you call a bear with no teeth?', punchline: 'A gummy bear!' },
    ];

    const joke = jokes[Math.floor(Math.random() * jokes.length)];

    const embed = new EmbedBuilder()
      .setColor('#FF6B9D')
      .setTitle('😂 Joke')
      .addFields(
        { name: 'Setup', value: joke.setup },
        { name: 'Punchline', value: `||${joke.punchline}||` }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }
}

module.exports = FunPlugin;
