/**
 * commands-prefix/daily.js
 * ---------------------------------------------------------
 * المطالبة بالمكافأة اليومية في نظام النقاط (Economy).
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

module.exports = {
  name: 'daily',
  aliases: ['يومي', 'مكافأة'],
  description: 'المطالبة بمكافأتك اليومية من النقاط',
  async execute(message) {
    const guildId = message.guild.id;
    const userId = message.author.id;

    if (!db.canClaimDaily(guildId, userId)) {
      return message.reply('⏳ لقد طالبت بمكافأتك اليومية بالفعل، حاول مرة أخرى بعد مرور 24 ساعة.');
    }

    const settings = db.getGuildSettings(guildId);
    const amount = settings.dailyRewardAmount || 50;

    db.addBalance(guildId, userId, amount);
    db.setDailyClaimed(guildId, userId);

    const newBalance = db.getBalance(guildId, userId);

    return message.reply({
      embeds: [new EmbedBuilder()
        .setColor(0x2ecc71)
        .setDescription(`🎁 حصلت على **${amount}** نقطة كمكافأة يومية!\nرصيدك الحالي: **${newBalance}** نقطة.`)]
    });
  }
};
