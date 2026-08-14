/**
 * commands-prefix/purchases.js
 * ---------------------------------------------------------
 * يعرض للعضو سجل مشترياته الخاصة (وليس مشتريات الآخرين، حفاظاً
 * على الخصوصية - سجل مشتريات أي عميل آخر متاح فقط للإدارة عبر
 * أمر السلاش /history).
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

module.exports = {
  name: 'purchases',
  aliases: ['مشترياتي', 'طلباتي'],
  description: 'عرض سجل مشترياتك الخاصة من المتجر',
  async execute(message) {
    const history = db.getCustomerHistory(message.guild.id, message.author.id);

    if (history.length === 0) {
      return message.reply('لا يوجد لديك أي عمليات شراء مسجلة بعد.');
    }

    const totalSpent = history.reduce((sum, s) => sum + (s.price || 0), 0);
    const lines = history.slice(0, 10).map((s, i) =>
      `**${i + 1}.** ${s.bundle} (${s.color}) — <t:${Math.floor(new Date(s.createdAt).getTime() / 1000)}:R>`
    );

    const embed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle('🛍️ سجل مشترياتك')
      .setDescription(lines.join('\n'))
      .addFields(
        { name: 'عدد الطلبات', value: `${history.length}`, inline: true },
        { name: 'إجمالي الإنفاق', value: `${totalSpent}`, inline: true }
      );

    return message.reply({ embeds: [embed] });
  }
};
