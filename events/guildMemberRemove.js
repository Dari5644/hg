/**
 * events/guildMemberRemove.js
 * ---------------------------------------------------------
 * يرسل بطاقة وداع (Leave Card) عند مغادرة عضو، بنفس منطق الحماية
 * من الأخطاء المستخدم في بطاقة الترحيب.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');
const { generateLeaveCard } = require('../handlers/welcomeCard');

module.exports = {
  name: 'guildMemberRemove',
  async execute(member) {
    const settings = db.getGuildSettings(member.guild.id);
    if (!settings.welcomeChannelId) return;

    const channel = member.guild.channels.cache.get(settings.welcomeChannelId);
    if (!channel) return;

    try {
      const attachment = await generateLeaveCard(member);
      await channel.send({ files: [attachment] });
    } catch (err) {
      console.error('⚠️ فشل توليد بطاقة الوداع:', err.message);
      channel.send({
        embeds: [new EmbedBuilder()
          .setColor(0xe74c3c)
          .setDescription(`👋 غادرنا ${member.user.tag}. نتمنى له التوفيق.`)
          .setTimestamp()]
      }).catch(() => {});
    }
  }
};
