/**
 * commands/ticket.js
 * ---------------------------------------------------------
 * نظام تذاكر متقدم:
 * - /ticket-setup : يرسل رسالة ثابتة بها قائمة اختيار لفتح تذكرة (نوع الطلب)
 * - أزرار داخل التذكرة: استلام / إلغاء استلام / إضافة عضو / حظر من التذاكر /
 *   طلب نسخة (Transcript) / إغلاق
 * ---------------------------------------------------------
 */

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  PermissionFlagsBits,
  ChannelType,
  UserSelectMenuBuilder
} = require('discord.js');
const db = require('../database/db');

const TICKET_TYPES = [
  { value: 'purchase', label: 'استفسار عن شراء', emoji: '🛒' },
  { value: 'support', label: 'مشكلة تقنية / دعم', emoji: '🛠️' },
  { value: 'complaint', label: 'شكوى', emoji: '⚠️' },
  { value: 'other', label: 'أخرى', emoji: '📄' }
];

function buildTicketPanelComponents() {
  const select = new StringSelectMenuBuilder()
    .setCustomId('ticket_open_select')
    .setPlaceholder('اختر نوع التذكرة لفتحها 📩')
    .addOptions(TICKET_TYPES.map(t => ({ label: t.label, value: t.value, emoji: t.emoji })));

  return [new ActionRowBuilder().addComponents(select)];
}

function buildTicketControlRow(ticket) {
  const row = new ActionRowBuilder();
  row.addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_claim')
      .setLabel(ticket.status === 'claimed' ? `تم الاستلام` : 'استلام')
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Success)
      .setDisabled(ticket.status === 'claimed'),
    new ButtonBuilder()
      .setCustomId('ticket_unclaim')
      .setLabel('إلغاء الاستلام')
      .setEmoji('↩️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(ticket.status !== 'claimed'),
    new ButtonBuilder()
      .setCustomId('ticket_transcript')
      .setLabel('طلب نسخة')
      .setEmoji('📄')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('ticket_close')
      .setLabel('إغلاق التذكرة')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );
  return row;
}

module.exports = {
  buildTicketPanelComponents,
  buildTicketControlRow,

  data: [
    new SlashCommandBuilder()
      .setName('ticket-setup')
      .setDescription('إرسال لوحة فتح التذاكر الثابتة في هذه القناة')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    new SlashCommandBuilder()
      .setName('ticket-add')
      .setDescription('إضافة عضو إلى التذكرة الحالية')
      .addUserOption(opt => opt.setName('العضو').setDescription('العضو المراد إضافته').setRequired(true)),

    new SlashCommandBuilder()
      .setName('ticket-ban')
      .setDescription('منع عضو من فتح تذاكر جديدة')
      .addUserOption(opt => opt.setName('العضو').setDescription('العضو').setRequired(true))
      .addBooleanOption(opt => opt.setName('حظر').setDescription('true للحظر / false لإلغاء الحظر').setRequired(true))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
  ],

  async execute(interaction) {
    const { commandName, guild } = interaction;

    if (commandName === 'ticket-setup') {
      const embed = new EmbedBuilder()
        .setColor(0x1abc9c)
        .setTitle('📩 نظام الدعم والتذاكر - MW3 Store')
        .setDescription('اختر نوع طلبك من القائمة أدناه لفتح تذكرة خاصة بك وسيقوم فريقنا بالرد عليك في أقرب وقت.');

      await interaction.channel.send({ embeds: [embed], components: buildTicketPanelComponents() });
      return interaction.reply({ content: '✅ تم إرسال لوحة التذاكر.', ephemeral: true });
    }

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
        content: ban
          ? `🚫 تم منع ${user} من فتح تذاكر جديدة.`
          : `✅ تم رفع الحظر عن ${user}.`,
        ephemeral: true
      });
    }
  },

  /* ============ فتح تذكرة عبر القائمة المنسدلة ============ */
  async openTicket(interaction, ticketType) {
    const { guild, user } = interaction;
    const settings = db.getGuildSettings(guild.id);

    if (db.isTicketBanned(guild.id, user.id)) {
      return interaction.reply({ content: '🚫 أنت ممنوع من فتح تذاكر جديدة.', ephemeral: true });
    }

    const typeLabel = TICKET_TYPES.find(t => t.value === ticketType)?.label || 'عام';

    const overwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: guild.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }
    ];
    if (settings.staffRoleId) {
      overwrites.push({ id: settings.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] });
    }

    const channel = await guild.channels.create({
      name: `ticket-${user.username}`.toLowerCase().slice(0, 90),
      type: ChannelType.GuildText,
      parent: settings.ticketCategoryId || null,
      permissionOverwrites: overwrites
    });

    const ticket = db.createTicket({ guildId: guild.id, channelId: channel.id, ownerId: user.id, topic: typeLabel });

    const embed = new EmbedBuilder()
      .setColor(0x1abc9c)
      .setTitle(`🎫 تذكرة جديدة — ${typeLabel}`)
      .setDescription(`مرحباً ${user} 👋\nالنوع: **${typeLabel}**\nسيقوم أحد أعضاء الفريق بالرد عليك قريباً.`)
      .setThumbnail(user.displayAvatarURL())
      .setFooter({ text: `MW3 Store | معرف التذكرة: ${ticket.id}` });

    await channel.send({
      content: settings.staffRoleId ? `<@&${settings.staffRoleId}>` : undefined,
      embeds: [embed],
      components: [buildTicketControlRow(ticket)]
    });

    return interaction.reply({ content: `✅ تم فتح تذكرتك: ${channel}`, ephemeral: true });
  },

  /* ============ معالجة أزرار التحكم داخل التذكرة ============ */
  async handleControlButton(interaction) {
    const ticket = db.getTicketByChannel(interaction.channel.id);
    if (!ticket) return interaction.reply({ content: '❌ لم يتم العثور على بيانات هذه التذكرة.', ephemeral: true });

    const settings = db.getGuildSettings(interaction.guild.id);
    const action = interaction.customId;

    if (action === 'ticket_claim') {
      db.updateTicket(interaction.channel.id, { status: 'claimed', claimedBy: interaction.user.id });

      // منع باقي الإداريين مؤقتاً من الكتابة (ليس من الرؤية) للحفاظ على تنظيم الرد
      if (settings.staffRoleId) {
        await interaction.channel.permissionOverwrites.edit(settings.staffRoleId, { SendMessages: false }).catch(() => {});
      }
      await interaction.channel.permissionOverwrites.edit(interaction.user.id, { SendMessages: true, ViewChannel: true }).catch(() => {});

      const updated = db.getTicketByChannel(interaction.channel.id);
      await interaction.update({ components: [buildTicketControlRow(updated)] });
      return interaction.followUp({ content: `🙋 استلم ${interaction.user} هذه التذكرة.` });
    }

    if (action === 'ticket_unclaim') {
      db.updateTicket(interaction.channel.id, { status: 'open', claimedBy: null });

      if (settings.staffRoleId) {
        await interaction.channel.permissionOverwrites.edit(settings.staffRoleId, { SendMessages: true }).catch(() => {});
      }

      const updated = db.getTicketByChannel(interaction.channel.id);
      await interaction.update({ components: [buildTicketControlRow(updated)] });
      return interaction.followUp({ content: `↩️ تم إلغاء استلام التذكرة من قبل ${interaction.user}.` });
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
          logChannel.send({
            embeds: [new EmbedBuilder()
              .setColor(0xe74c3c)
              .setTitle('🔒 تم إغلاق تذكرة')
              .setDescription(`صاحب التذكرة: <@${ticket.ownerId}> I أُغلقت بواسطة: ${interaction.user} I النوع: ${ticket.topic}`)
              .setTimestamp()]
          }).catch(() => {});
        }
      }

      setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
    }
  }
};
