/**
 * events/guildMemberAdd.js
 * ---------------------------------------------------------
 * يرسل بطاقة ترحيب مُولَّدة كصورة (Welcome Card) في القناة المحددة
 * مع نص احتياطي في حال فشل توليد الصورة، ويسجل الانضمام في قناة السجلات.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');
const { generateWelcomeCard } = require('../handlers/welcomeCard');
const { renderTemplateEmbed } = require('../handlers/renderTemplate');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    const settings = db.getGuildSettings(member.guild.id);

    if (settings.welcomeChannelId) {
      const channel = member.guild.channels.cache.get(settings.welcomeChannelId);
      if (channel) {
        try {
          const attachment = await generateWelcomeCard(member);
          await channel.send({ content: `${member} 🎉`, files: [attachment] });
        } catch (err) {
          console.error('⚠️ فشل توليد بطاقة الترحيب، سيتم إرسال رسالة نصية بديلة:', err.message);
          const embed = renderTemplateEmbed(member.guild.id, 'welcomeCaption', {
            customer: `${member}`,
            guildname: member.guild.name
          })
            .setThumbnail(member.user.displayAvatarURL())
            .setFooter({ text: `عضو رقم ${member.guild.memberCount}` })
            .setTimestamp();
          channel.send({ content: `${member}`, embeds: [embed] }).catch(() => {});
        }
      }
    }

    if (settings.joinLogChannelId) {
      const logChannel = member.guild.channels.cache.get(settings.joinLogChannelId);
      if (logChannel) {
        const accountAgeDays = Math.floor((Date.now() - member.user.createdTimestamp) / 86_400_000);
        logChannel.send({
          embeds: [new EmbedBuilder()
            .setColor(0x3498db)
            .setDescription(`➡️ انضمام: ${member} I عمر الحساب: ${accountAgeDays} يوم I المعرف: ${member.id}`)
            .setTimestamp()]
        }).catch(() => {});
      }
    }
  }
};
