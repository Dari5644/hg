/**
 * commands-prefix/close.js
 * ---------------------------------------------------------
 * نسخة نصية لإغلاق التذكرة الحالية (بديل لزر "إغلاق التذكرة")،
 * مخصصة للإدارة فقط. تعمل فقط داخل قناة تذكرة فعلية.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');
const { isStaffMember } = require('../handlers/permissions');

module.exports = {
  name: 'close',
  aliases: ['اغلاق', 'قفل'],
  description: 'إغلاق التذكرة الحالية (بديل نصي - للإدارة فقط)',
  async execute(message) {
    if (!isStaffMember(message.member, message.guild.id)) {
      return message.reply('⛔ هذا الأمر مخصص لفريق الإدارة فقط.');
    }

    const ticket = db.getTicketByChannel(message.channel.id);
    if (!ticket) {
      return message.reply('❌ هذه القناة ليست تذكرة.');
    }

    const settings = db.getGuildSettings(message.guild.id);
    await message.reply('🔒 سيتم إغلاق هذه التذكرة خلال 5 ثوانٍ...');

    db.updateTicket(message.channel.id, { status: 'closed', closedAt: new Date().toISOString() });

    if (settings.ticketLogChannelId) {
      const logChannel = message.guild.channels.cache.get(settings.ticketLogChannelId);
      if (logChannel) {
        logChannel.send({
          embeds: [new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('🔒 تم إغلاق تذكرة (عبر الأمر النصي)')
            .setDescription(`صاحب التذكرة: <@${ticket.ownerId}> I أُغلقت بواسطة: ${message.author} I النوع: ${ticket.topic}`)
            .setTimestamp()]
        }).catch(() => {});
      }
    }

    setTimeout(() => message.channel.delete().catch(() => {}), 5000);
  }
};
