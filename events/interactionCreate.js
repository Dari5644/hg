/**
 * events/interactionCreate.js
 * ---------------------------------------------------------
 * الموجّه المركزي لكل التفاعلات: أوامر السلاش، الأزرار،
 * القوائم المنسدلة، وإرسال النماذج (Modals).
 * ---------------------------------------------------------
 */

const ticketCommand = require('../commands/ticket');
const storeCommand = require('../commands/store');
const adminCommand = require('../commands/admin');

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    try {
      /* ================= أوامر السلاش ================= */
      if (interaction.isChatInputCommand()) {
        const command = interaction.client.commands.get(interaction.commandName);
        if (!command) return;
        return command.execute(interaction);
      }

      /* ================= القوائم المنسدلة ================= */
      if (interaction.isStringSelectMenu()) {
        if (interaction.customId === 'ticket_open_select') {
          const [ticketType] = interaction.values;
          return ticketCommand.openTicket(interaction, ticketType);
        }
      }

      /* ================= الأزرار ================= */
      if (interaction.isButton()) {
        const id = interaction.customId;

        // أزرار تقييم النجوم (خاص العميل): rate_<saleId>_<stars>
        if (id.startsWith('rate_')) {
          return storeCommand.handleRatingButton(interaction);
        }

        // أزرار التحكم داخل التذكرة
        if (['ticket_claim', 'ticket_unclaim', 'ticket_transcript', 'ticket_close'].includes(id)) {
          return ticketCommand.handleControlButton(interaction);
        }

        // أزرار طلبات التوظيف: app_accept_<id> / app_reject_<id> / app_blacklist_<id>
        if (id.startsWith('app_')) {
          return adminCommand.handleApplicationButton(interaction);
        }
      }

      /* ================= إرسال نماذج (Modals) ================= */
      if (interaction.isModalSubmit()) {
        // مكان مخصص لأي نماذج مستقبلية (مثال: نموذج تعديل إعدادات متقدم داخل ديسكورد)
        return;
      }
    } catch (err) {
      console.error('❌ خطأ أثناء معالجة التفاعل:', err);
      const errorPayload = { content: '⚠️ حدث خطأ غير متوقع أثناء تنفيذ هذا الإجراء.', ephemeral: true };
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(errorPayload).catch(() => {});
      } else {
        await interaction.reply(errorPayload).catch(() => {});
      }
    }
  }
};
