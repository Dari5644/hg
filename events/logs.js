/**
 * events/logs.js
 * ---------------------------------------------------------
 * نظام سجلات شامل: تعديل/حذف الرسائل، تحركات الصوت.
 * هذا الملف يُصدّر عدة معالجات (handlers) بدلاً من حدث واحد،
 * ويتم تسجيلها كلها داخل index.js عبر client.on(...)
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

function getLogChannel(guild) {
  const settings = db.getGuildSettings(guild.id);
  if (!settings.logChannelId) return null;
  return guild.channels.cache.get(settings.logChannelId) || null;
}

module.exports = {
  name: 'logsBundle',
  register(client) {
    // ----- تعديل رسالة -----
    client.on('messageUpdate', async (oldMsg, newMsg) => {
      if (!newMsg.guild || newMsg.author?.bot) return;
      if (oldMsg.content === newMsg.content) return;

      const logChannel = getLogChannel(newMsg.guild);
      if (!logChannel) return;

      logChannel.send({
        embeds: [new EmbedBuilder()
          .setColor(0xf39c12)
          .setTitle('✏️ تعديل رسالة')
          .setDescription(`الكاتب: ${newMsg.author} I القناة: ${newMsg.channel}`)
          .addFields(
            { name: 'قبل', value: oldMsg.content?.slice(0, 1000) || '—' },
            { name: 'بعد', value: newMsg.content?.slice(0, 1000) || '—' }
          )
          .setTimestamp()]
      }).catch(() => {});
    });

    // ----- حذف رسالة -----
    client.on('messageDelete', async (msg) => {
      if (!msg.guild || msg.author?.bot) return;
      const logChannel = getLogChannel(msg.guild);
      if (!logChannel) return;

      logChannel.send({
        embeds: [new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle('🗑️ حذف رسالة')
          .setDescription(`الكاتب: ${msg.author || 'غير معروف'} I القناة: ${msg.channel}`)
          .addFields({ name: 'المحتوى', value: msg.content?.slice(0, 1000) || '—' })
          .setTimestamp()]
      }).catch(() => {});
    });

    // ----- تحركات الصوت -----
    client.on('voiceStateUpdate', async (oldState, newState) => {
      const guild = newState.guild || oldState.guild;
      const logChannel = getLogChannel(guild);
      if (!logChannel) return;

      const member = newState.member || oldState.member;

      if (!oldState.channelId && newState.channelId) {
        logChannel.send({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setDescription(`🔊 ${member} دخل القناة الصوتية ${newState.channel}`).setTimestamp()] }).catch(() => {});
      } else if (oldState.channelId && !newState.channelId) {
        logChannel.send({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription(`🔇 ${member} غادر القناة الصوتية ${oldState.channel}`).setTimestamp()] }).catch(() => {});
      } else if (oldState.channelId !== newState.channelId) {
        logChannel.send({ embeds: [new EmbedBuilder().setColor(0x3498db).setDescription(`🔄 ${member} انتقل من ${oldState.channel} إلى ${newState.channel}`).setTimestamp()] }).catch(() => {});
      }
    });
  },

  // يُستدعى يدوياً من ticket.js عند تغيّر حالة التذكرة لتسجيل حدث في السجلات العامة
  async logTicketEvent(guild, description, color = 0x1abc9c) {
    const logChannel = getLogChannel(guild);
    if (!logChannel) return;
    logChannel.send({ embeds: [new EmbedBuilder().setColor(color).setDescription(description).setTimestamp()] }).catch(() => {});
  }
};
