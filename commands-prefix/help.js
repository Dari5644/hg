/**
 * commands-prefix/help.js
 * ---------------------------------------------------------
 * أمر مساعدة يعرض كل الأوامر النصية (Prefix) المتاحة للأعضاء.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

module.exports = {
  name: 'help',
  aliases: ['مساعدة', 'الاوامر'],
  description: 'عرض قائمة الأوامر النصية المتاحة',
  async execute(message) {
    const settings = db.getGuildSettings(message.guild.id);
    const prefix = settings.prefix || '!';

    const commands = message.client.prefixCommands;
    const lines = [...commands.values()]
      .filter((cmd, idx, arr) => arr.findIndex(c => c.name === cmd.name) === idx) // إزالة التكرار من الأسماء المستعارة
      .map(cmd => `**${prefix}${cmd.name}** — ${cmd.description}`);

    const embed = new EmbedBuilder()
      .setColor(0x1abc9c)
      .setTitle('📖 قائمة الأوامر النصية — MW3 Store')
      .setDescription(lines.join('\n'))
      .setFooter({ text: `البادئة الحالية: ${prefix}` });

    return message.reply({ embeds: [embed] });
  }
};
