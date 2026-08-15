/**
 * commands-prefix/done.js
 * ---------------------------------------------------------
 * نسخة نصية من أمر البيع (بديل لـ /done) - مخصصة للإدارة فقط.
 * تستخدم نفس تدفق الاختيار من قوائم منسدلة (الحزم/الألوان المحفوظة
 * من لوحة التحكم) المستخدم في أمر السلاش، فقط تبدأ بمنشن العميل.
 *
 * الاستخدام: !done @العميل [سعر مخصص اختياري]
 * ---------------------------------------------------------
 */

const db = require('../database/db');
const { isStaffMember } = require('../handlers/permissions');
const { startDoneSession } = require('../commands/store');

module.exports = {
  name: 'done',
  aliases: ['بيع', 'تم'],
  description: 'تسجيل عملية بيع (بديل نصي لأمر /done - للإدارة فقط)',
  async execute(message, args) {
    if (!isStaffMember(message.member, message.guild.id)) {
      return message.reply('⛔ هذا الأمر مخصص لفريق الإدارة فقط.');
    }

    const customer = message.mentions.users.first();
    if (!customer) {
      return message.reply('❌ الصيغة الصحيحة: `!done @العميل [سعر مخصص اختياري]`');
    }

    // آخر جزء رقمي بعد إزالة المنشن يُعتبر سعراً مخصصاً اختيارياً
    const rest = message.content.replace(/<@!?\d+>/, '').trim();
    const priceOverride = rest && !isNaN(Number(rest)) ? Number(rest) : null;

    const result = startDoneSession({
      guildId: message.guild.id,
      staffId: message.author.id,
      customerId: customer.id,
      priceOverride
    });

    if (result.error) {
      return message.reply(result.error);
    }

    return message.reply({ embeds: result.embeds, components: result.components });
  }
};
