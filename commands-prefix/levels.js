/**
 * commands-prefix/levels.js
 * ---------------------------------------------------------
 * يعرض رصيد ومستوى العضو في نظام النقاط (Economy)، ويحسب المستوى
 * ببساطة كل 500 نقطة = مستوى واحد.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

function calcLevel(balance) {
  return Math.floor(balance / 500) + 1;
}

module.exports = {
  name: 'levels',
  aliases: ['مستواي', 'رتبتي'],
  description: 'عرض رصيدك ومستواك في نظام النقاط',
  async execute(message) {
    const target = message.mentions.users.first() || message.author;
    const balance = db.getBalance(message.guild.id, target.id);
    const level = calcLevel(balance);
    const nextLevelAt = level * 500;

    const embed = new EmbedBuilder()
      .setColor(0x3498db)
      .setTitle(`📊 مستوى ${target.username}`)
      .setThumbnail(target.displayAvatarURL())
      .addFields(
        { name: 'الرصيد', value: `${balance} نقطة`, inline: true },
        { name: 'المستوى', value: `${level}`, inline: true },
        { name: 'النقاط المتبقية للمستوى التالي', value: `${Math.max(nextLevelAt - balance, 0)}`, inline: true }
      );

    return message.reply({ embeds: [embed] });
  }
};
