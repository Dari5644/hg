/**
 * commands-prefix/balance.js
 * ---------------------------------------------------------
 * عرض الرصيد الحالي، وأمر مستعار لعرض قائمة صدارة الاقتصاد.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

module.exports = {
  name: 'balance',
  aliases: ['رصيد', 'نقاطي', 'toplevels'],
  description: 'عرض رصيدك الحالي أو قائمة صدارة النقاط (استخدم: !balance top)',
  async execute(message, args) {
    if (args[0] === 'top' || args[0] === 'الصدارة') {
      const top = db.getEconomyLeaderboard(message.guild.id).slice(0, 10);
      if (top.length === 0) return message.reply('لا توجد بيانات اقتصاد مسجلة بعد.');

      const lines = top.map((e, i) => `${['🥇', '🥈', '🥉'][i] || `#${i + 1}`} <@${e.userId}> — ${e.balance} نقطة`);
      return message.reply({
        embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('🏆 صدارة النقاط').setDescription(lines.join('\n'))]
      });
    }

    const target = message.mentions.users.first() || message.author;
    const balance = db.getBalance(message.guild.id, target.id);
    return message.reply(`💰 رصيد ${target}: **${balance}** نقطة.`);
  }
};
