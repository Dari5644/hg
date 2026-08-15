/**
 * commands-prefix/help.js
 * ---------------------------------------------------------
 * أمر مساعدة يعرض كل الأوامر النصية (Prefix) لكل الأعضاء، بالإضافة
 * إلى قائمة أوامر السلاش المسجّلة حالياً (مفيد جداً للتأكد من أن
 * الأوامر تم تحميلها فعلاً حتى لو لم تظهر بعد في قائمة "/" بديسكورد).
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');
const { isStaffMember } = require('../handlers/permissions');

module.exports = {
  name: 'help',
  aliases: ['مساعدة', 'الاوامر'],
  description: 'عرض كل الأوامر النصية وأوامر السلاش المتاحة',
  async execute(message) {
    const settings = db.getGuildSettings(message.guild.id);
    const prefix = settings.prefix || '!';

    const prefixCommands = message.client.prefixCommands;
    const prefixLines = [...prefixCommands.values()]
      .filter((cmd, idx, arr) => arr.findIndex(c => c.name === cmd.name) === idx)
      .map(cmd => `**${prefix}${cmd.name}** — ${cmd.description}`);

    const embed = new EmbedBuilder()
      .setColor(0x1abc9c)
      .setTitle('📖 قائمة الأوامر — MW3 Store')
      .addFields({ name: '💬 الأوامر النصية (لكل الأعضاء)', value: prefixLines.join('\n') || '—' })
      .setFooter({ text: `البادئة الحالية: ${prefix}` });

    // أوامر السلاش تظهر فقط للإدارة، وتُعرض هنا كأسماء فقط للتأكد من أنها محمّلة في البوت
    if (isStaffMember(message.member, message.guild.id)) {
      const slashNames = [...message.client.commands.keys()].map(n => `\`/${n}\``).join(' , ');
      embed.addFields({
        name: '⚡ أوامر السلاش المحمّلة حالياً (إدارة فقط)',
        value: slashNames || 'لا يوجد أوامر محمّلة'
      });
      embed.addFields({
        name: 'ملاحظة',
        value: 'إن كانت هذه الأوامر لا تظهر عند كتابة "/" في ديسكورد رغم ظهورها هنا، راجع تبويب "🩺 تشخيص" في لوحة التحكم الرئيسية.'
      });
    }

    return message.reply({ embeds: [embed] });
  }
};
