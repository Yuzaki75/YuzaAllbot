const { SlashCommandBuilder } = require('discord.js');

const RESPONSES_8BALL = [
  'Yes.',
  'No.',
  'Maybe.',
  'Definitely.',
  'Not right now.',
  'Ask again later.'
];

const JOKES = [
  'Why do programmers prefer dark mode? Because light attracts bugs.',
  'There are 10 types of people in the world: those who understand binary and those who do not.',
  'I would tell you a UDP joke, but you might not get it.'
];

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

module.exports = {
  name: 'fun',
  slashCommands: [
    new SlashCommandBuilder()
      .setName('8ball')
      .setDescription('Ask the magic 8-ball a question')
      .addStringOption((option) => option.setName('question').setDescription('Your question').setRequired(true)),
    new SlashCommandBuilder()
      .setName('dice')
      .setDescription('Roll a die')
      .addIntegerOption((option) =>
        option.setName('sides').setDescription('Number of sides').setMinValue(2).setMaxValue(100)
      ),
    new SlashCommandBuilder().setName('flip').setDescription('Flip a coin'),
    new SlashCommandBuilder().setName('joke').setDescription('Tell a random joke')
  ],
  commands: {
    async '8ball'(interaction) {
      const question = interaction.options.getString('question', true);
      await interaction.reply(`Question: ${question}\nAnswer: ${pickRandom(RESPONSES_8BALL)}`);
    },

    async dice(interaction) {
      const sides = interaction.options.getInteger('sides') || 6;
      const roll = Math.floor(Math.random() * sides) + 1;
      await interaction.reply(`Rolled a d${sides}: ${roll}`);
    },

    async flip(interaction) {
      const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
      await interaction.reply(`Coin flip: ${result}`);
    },

    async joke(interaction) {
      await interaction.reply(pickRandom(JOKES));
    }
  }
};
