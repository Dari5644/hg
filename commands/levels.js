/**
 * commands/levels.js
 * ---------------------------------------------------------
 * أمر /history لعرض سجل مشتريات عميل معيّن وإحصائياته.
 * ---------------------------------------------------------
 */

const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../database/db');
const { ensureStaff } = require('../handlers/permissions');

module.exports = {
  data: [
    new SlashCommandBuilder()
      .setName('history')
      .setDescription('عرض سجل مشتريات عميل')
      .addUserOption(opt => opt.setName('العميل').setDescription('العميل').setRequired(true))
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  ],

  async execute(interaction) {
    if (!(await ensureStaff(interaction))) return;

    const customer = interaction.options.getUser('العميل');
    const history = db.getCustomerHistory(interaction.guild.id, customer.id);

    if (history.length === 0) {
      return interaction.reply({ content: `لا يوجد سجل مشتريات لهذا العميل: ${customer}`, ephemeral: true });
    }

    const totalSpent = history.reduce((sum, s) => sum + (s.price || 0), 0);
    const lines = history.slice(0, 15).map((s, i) =>
      `**${i + 1}.** ${s.bundle} (${s.color}) — ${s.price || 0} — <t:${Math.floor(new Date(s.createdAt).getTime() / 1000)}:R>`
    );

    const embed = new EmbedBuilder()
      .setColor(0x9b59b6)
      .setTitle(`📜 سجل مشتريات ${customer.username}`)
      .setDescription(lines.join('\n'))
      .addFields(
        { name: 'عدد العمليات', value: `${history.length}`, inline: true },
        { name: 'إجمالي الإنفاق', value: `${totalSpent}`, inline: true }
      )
      .setThumbnail(customer.displayAvatarURL());

    return interaction.reply({ embeds: [embed] });
  }
};
