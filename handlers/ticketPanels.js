/**
 * handlers/ticketPanels.js
 * ---------------------------------------------------------
 * يدير اللوحات الديناميكية لفتح التذاكر (المُنشأة بالكامل من لوحة
 * التحكم): بناء رسالة اللوحة + القائمة المنسدلة الثابتة، إرسالها
 * أو تحديثها في القناة المحددة، ومعالجة اختيار المستخدم لفتح تذكرة.
 * ---------------------------------------------------------
 */

const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const db = require('../database/db');
const { createTicketChannel } = require('../commands/ticket');

function buildPanelEmbed(panel) {
  const embed = new EmbedBuilder()
    .setColor(0x1abc9c)
    .setTitle(panel.panelTitle)
    .setDescription(panel.panelDescription);
  if (panel.panelImageUrl) embed.setImage(panel.panelImageUrl);
  return embed;
}

function buildPanelSelectRow(panel) {
  if (!panel.sections || panel.sections.length === 0) return null;

  const select = new StringSelectMenuBuilder()
    .setCustomId(`panel_select_${panel.id}`)
    .setPlaceholder('اختر نوع التذكرة لفتحها 📩')
    .addOptions(panel.sections.map(s => ({
      label: s.label,
      value: s.id,
      description: s.description ? s.description.slice(0, 90) : undefined,
      emoji: s.emoji || undefined
    })));

  return new ActionRowBuilder().addComponents(select);
}

/**
 * يرسل (أو يعيد إرسال) لوحة تذاكر إلى قناتها المضبوطة، ويخزّن
 * معرّف الرسالة الناتجة لتكون "ثابتة" (Static/Persistent) عبر عمليات
 * إعادة تشغيل البوت.
 */
async function postPanel(client, panel) {
  if (!panel.panelChannelId) throw new Error('لم يتم تحديد قناة لهذه اللوحة.');
  if (!panel.sections || panel.sections.length === 0) throw new Error('أضف قسماً واحداً على الأقل قبل نشر اللوحة.');

  const guild = client.guilds.cache.get(panel.guildId);
  if (!guild) throw new Error('تعذر العثور على السيرفر.');

  const channel = guild.channels.cache.get(panel.panelChannelId);
  if (!channel) throw new Error('تعذر العثور على القناة المحددة.');

  const row = buildPanelSelectRow(panel);
  const message = await channel.send({ embeds: [buildPanelEmbed(panel)], components: [row] });

  db.updateTicketPanel(panel.id, { messageId: message.id });
  return message;
}

function registerTicketPanelHandlers(client) {
  client.on('interactionCreate', async (interaction) => {
    if (!interaction.isStringSelectMenu()) return;
    if (!interaction.customId.startsWith('panel_select_')) return;

    const panelId = interaction.customId.replace('panel_select_', '');
    const panel = db.getTicketPanel(panelId);
    if (!panel) {
      return interaction.reply({ content: '❌ هذه اللوحة لم تعد متاحة.', ephemeral: true });
    }

    const [sectionId] = interaction.values;
    const section = db.findPanelSection(panelId, sectionId);
    if (!section) {
      return interaction.reply({ content: '❌ هذا القسم لم يعد متاحاً.', ephemeral: true });
    }

    const result = await createTicketChannel({ guild: interaction.guild, user: interaction.user, section, panel });

    if (result.error) {
      return interaction.reply({ content: result.error, ephemeral: true });
    }

    return interaction.reply({ content: `✅ تم فتح تذكرتك: ${result.channel}`, ephemeral: true });
  });
}

module.exports = { buildPanelEmbed, buildPanelSelectRow, postPanel, registerTicketPanelHandlers };
