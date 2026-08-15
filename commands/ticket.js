/**
 * commands/ticket.js
 * ---------------------------------------------------------
 * نظام تذاكر ديناميكي بالكامل - لا توجد أقسام أو فئات مكتوبة يدوياً
 * في الكود؛ كل الأقسام (Sections) تُنشأ وتُدار من لوحة التحكم
 * وتُخزَّن في قاعدة البيانات (انظر database/db.js -> ticketPanels).
 *
 * كل نص/عنوان/لون تُرسله هذه الوحدة (رسالة فتح التذكرة، إشعارات
 * الاستلام/التذكير/التصعيد/الإغلاق، وأسماء الأزرار) قابل للتعديل
 * بالكامل من تبويب "قوالب الرسائل" في لوحة التحكم - انظر
 * database/templates.js و handlers/renderTemplate.js.
 *
 * هذا الملف يحتوي:
 * - أوامر سلاش إدارية: /ticket-add /ticket-ban
 * - دالة createTicketChannel(): تُستدعى من handlers/ticketPanels.js
 *   عند اختيار المستخدم لقسم من القائمة المنسدلة الديناميكية.
 * - أزرار التحكم داخل التذكرة: استلام / إلغاء استلام / تذكير المشرف /
 *   استدعاء رتبة أكبر / طلب نسخة / إغلاق.
 * ---------------------------------------------------------
 */

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  ChannelType
} = require('discord.js');
const db = require('../database/db');
const { ensureStaff } = require('../handlers/permissions');
const { renderTemplateEmbed, renderTemplateText, getButtonLabel } = require('../handlers/renderTemplate');

function buildTicketControlRow(guildId, ticket) {
  const label = (id, fallback) => getButtonLabel(guildId, 'ticketCreated', id, fallback);

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_claim')
      .setLabel(ticket.status === 'claimed' ? 'تم الاستلام' : label('ticket_claim', 'استلام التذكرة'))
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Success)
      .setDisabled(ticket.status === 'claimed'),
    new ButtonBuilder()
      .setCustomId('ticket_unclaim')
      .setLabel(label('ticket_unclaim', 'إلغاء الاستلام'))
      .setEmoji('↩️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(ticket.status !== 'claimed'),
    new ButtonBuilder()
      .setCustomId('ticket_remind')
      .setLabel(label('ticket_remind', 'تذكير المشرف'))
      .setEmoji('🔔')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('ticket_escalate')
      .setLabel(label('ticket_escalate', 'استدعاء رتبة أكبر'))
      .setEmoji('📢')
      .setStyle(ButtonStyle.Primary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_transcript')
      .setLabel(label('ticket_transcript', 'طلب نسخة'))
      .setEmoji('📄')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('ticket_close')
      .setLabel(label('ticket_close', 'إغلاق التذكرة'))
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );

  return [row1, row2];
}

/**
 * ينشئ قناة تذكرة جديدة بناءً على إعدادات قسم (section) من لوحة ديناميكية.
 * تُستدعى من handlers/ticketPanels.js عند اختيار المستخدم لقسم من القائمة.
 */
async function createTicketChannel({ guild, user, section, panel }) {
  const settings = db.getGuildSettings(guild.id);

  if (db.isTicketBanned(guild.id, user.id)) {
    return { error: '🚫 أنت ممنوع من فتح تذاكر جديدة.' };
  }

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
    { id: guild.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }
  ];

  // رتبة الفريق الخاصة بهذا القسم تحديداً، وإلا رتبة الفريق العامة من الإعدادات
  const staffRoleId = section.staffRoleId || settings.staffRoleId;
  if (staffRoleId) {
    overwrites.push({ id: staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] });
  }

  const channel = await guild.channels.create({
    name: `ticket-${user.username}`.toLowerCase().replace(/[^a-z0-9\-]/g, '').slice(0, 90) || `ticket-${user.id}`,
    type: ChannelType.GuildText,
    parent: section.categoryId || settings.ticketCategoryId || null,
    permissionOverwrites: overwrites
  });

  const ticket = db.createTicket({ guildId: guild.id, channelId: channel.id, ownerId: user.id, topic: section.label });

  const vars = {
    customer: `${user}`,
    section: section.label,
    staffrole: staffRoleId ? `<@&${staffRoleId}>` : 'لا يوجد',
    ticketid: ticket.id
  };

  const embed = renderTemplateEmbed(guild.id, 'ticketCreated', vars)
    .setThumbnail(user.displayAvatarURL())
    .setFooter({ text: `MW3 Store | معرف التذكرة: ${ticket.id}` });

  // صورة قسم اللوحة الديناميكية (إن وُجدت) لها الأولوية على صورة القالب العامة
  if (panel.panelImageUrl && !embed.data.image) embed.setImage(panel.panelImageUrl);

  await channel.send({
    content: staffRoleId ? `<@&${staffRoleId}>` : undefined,
    embeds: [embed],
    components: buildTicketControlRow(guild.id, ticket)
  });

  return { channel, ticket };
}

module.exports = {
  buildTicketControlRow,
  createTicketChannel,

  data: [
    new SlashCommandBuilder()
      .setName('ticket-add')
      .setDescription('إضافة عضو إلى التذكرة الحالية')
      .addUserOption(opt => opt.setName('العضو').setDescription('العضو المراد إضافته').setRequired(true))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

    new SlashCommandBuilder()
      .setName('ticket-ban')
      .setDescription('منع عضو من فتح تذاكر جديدة')
      .addUserOption(opt => opt.setName('العضو').setDescription('العضو').setRequired(true))
      .addBooleanOption(opt => opt.setName('حظر').setDescription('true للحظر / false لإلغاء الحظر').setRequired(true))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
  ],

  async execute(interaction) {
    if (!(await ensureStaff(interaction))) return;

    const { commandName, guild } = interaction;

    if (commandName === 'ticket-add') {
      const ticket = db.getTicketByChannel(interaction.channel.id);
      if (!ticket) return interaction.reply({ content: '❌ هذه القناة ليست تذكرة.', ephemeral: true });

      const user = interaction.options.getUser('العضو');
      await interaction.channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true
      });
      ticket.addedUsers.push(user.id);
      db.updateTicket(interaction.channel.id, { addedUsers: ticket.addedUsers });

      return interaction.reply({ content: `✅ تمت إضافة ${user} إلى التذكرة.` });
    }

    if (commandName === 'ticket-ban') {
      const user = interaction.options.getUser('العضو');
      const ban = interaction.options.getBoolean('حظر');
      db.setTicketBan(guild.id, user.id, ban);
      return interaction.reply({
        content: ban ? `🚫 تم منع ${user} من فتح تذاكر جديدة.` : `✅ تم رفع الحظر عن ${user}.`,
        ephemeral: true
      });
    }
  },

  /* ============ معالجة أزرار التحكم داخل التذكرة ============ */
  async handleControlButton(interaction) {
    const ticket = db.getTicketByChannel(interaction.channel.id);
    if (!ticket) return interaction.reply({ content: '❌ لم يتم العثور على بيانات هذه التذكرة.', ephemeral: true });

    // كل أزرار التحكم (استلام/تذكير/تصعيد/إغلاق...) مخصصة لفريق العمل فقط،
    // وليس لصاحب التذكرة نفسه أو أي عضو آخر تمت إضافته إليها.
    if (!(await ensureStaff(interaction))) return;

    const guildId = interaction.guild.id;
    const settings = db.getGuildSettings(guildId);
    const action = interaction.customId;

    if (action === 'ticket_claim') {
      db.updateTicket(interaction.channel.id, { status: 'claimed', claimedBy: interaction.user.id });

      if (settings.staffRoleId) {
        await interaction.channel.permissionOverwrites.edit(settings.staffRoleId, { SendMessages: false }).catch(() => {});
      }
      await interaction.channel.permissionOverwrites.edit(interaction.user.id, { SendMessages: true, ViewChannel: true }).catch(() => {});

      const updated = db.getTicketByChannel(interaction.channel.id);
      await interaction.update({ components: buildTicketControlRow(guildId, updated) });
      const text = renderTemplateText(guildId, 'ticketClaimed', { staff: `${interaction.user}` });
      return interaction.followUp({ content: text || `🙋 استلم ${interaction.user} هذه التذكرة.` });
    }

    if (action === 'ticket_unclaim') {
      db.updateTicket(interaction.channel.id, { status: 'open', claimedBy: null });

      if (settings.staffRoleId) {
        await interaction.channel.permissionOverwrites.edit(settings.staffRoleId, { SendMessages: true }).catch(() => {});
      }

      const updated = db.getTicketByChannel(interaction.channel.id);
      await interaction.update({ components: buildTicketControlRow(guildId, updated) });
      const text = renderTemplateText(guildId, 'ticketUnclaimed', { staff: `${interaction.user}` });
      return interaction.followUp({ content: text || `↩️ تم إلغاء استلام التذكرة من قبل ${interaction.user}.` });
    }

    if (action === 'ticket_remind') {
      if (!ticket.claimedBy) {
        return interaction.reply({ content: 'ℹ️ لم يتم استلام هذه التذكرة بعد من أي مشرف.', ephemeral: true });
      }
      const text = renderTemplateText(guildId, 'ticketRemind', { staff: `<@${ticket.claimedBy}>` });
      return interaction.reply({ content: text || `🔔 تذكير لـ <@${ticket.claimedBy}>: يوجد رد بانتظارك في هذه التذكرة.` });
    }

    if (action === 'ticket_escalate') {
      if (!settings.higherStaffRoleId) {
        return interaction.reply({ content: 'ℹ️ لم يتم ضبط رتبة الإدارة العليا في لوحة التحكم بعد.', ephemeral: true });
      }
      const text = renderTemplateText(guildId, 'ticketEscalate', {
        staffrole: `<@&${settings.higherStaffRoleId}>`,
        staff: `${interaction.user}`
      });
      return interaction.reply({ content: text || `📢 تم استدعاء <@&${settings.higherStaffRoleId}> للمساعدة في هذه التذكرة بواسطة ${interaction.user}.` });
    }

    if (action === 'ticket_transcript') {
      await interaction.deferReply({ ephemeral: true });
      const messages = await interaction.channel.messages.fetch({ limit: 100 });
      const sorted = [...messages.values()].reverse();
      const lines = sorted.map(m => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}`);
      const buffer = Buffer.from(lines.join('\n'), 'utf-8');

      return interaction.editReply({
        content: '📄 هذه نسخة من محادثة التذكرة:',
        files: [{ attachment: buffer, name: `transcript-${ticket.id}.txt` }]
      });
    }

    if (action === 'ticket_close') {
      await interaction.reply({ content: '🔒 سيتم إغلاق هذه التذكرة خلال 5 ثوانٍ...' });

      db.updateTicket(interaction.channel.id, { status: 'closed', closedAt: new Date().toISOString() });

      if (settings.ticketLogChannelId) {
        const logChannel = interaction.guild.channels.cache.get(settings.ticketLogChannelId);
        if (logChannel) {
          const embed = renderTemplateEmbed(guildId, 'ticketClosed', {
            owner: `<@${ticket.ownerId}>`,
            staff: `${interaction.user}`,
            section: ticket.topic
          }).setTimestamp();
          logChannel.send({ embeds: [embed] }).catch(() => {});
        }
      }

      setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
    }
  }
};
