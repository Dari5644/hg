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

      /* ================= الاقتراحات التلقائية (Autocomplete) ================= */
      if (interaction.isAutocomplete()) {
        const command = interaction.client.commands.get(interaction.commandName);
        if (!command || typeof command.autocomplete !== 'function') return;
        return command.autocomplete(interaction);
      }

      /* ================= القوائم المنسدلة ================= */
      if (interaction.isStringSelectMenu()) {
        const id = interaction.customId;

        // اختيار الحزمة/اللون أثناء تدفق /done: done_bundle_<sessionId> / done_color_<sessionId>
        if (id.startsWith('done_bundle_') || id.startsWith('done_color_')) {
          return storeCommand.handleDoneComponent(interaction);
        }

        // ملاحظة: اختيار قسم من لوحة تذاكر ديناميكية (panel_select_<panelId>)
        // يُعالَج مباشرة داخل handlers/ticketPanels.js عبر مستمع منفصل،
        // حتى تبقى منطقياً مرتبطة بملف إدارة اللوحات الديناميكية.
      }

      /* ================= الأزرار ================= */
      if (interaction.isButton()) {
        const id = interaction.customId;

        // أزرار تقييم النجوم (خاص العميل): rate_<saleId>_<stars>
        if (id.startsWith('rate_')) {
          return storeCommand.handleRatingButton(interaction);
        }

        // أزرار تأكيد/إلغاء تدفق /done: done_confirm_<sessionId> / done_cancel_<sessionId>
        if (id.startsWith('done_confirm_') || id.startsWith('done_cancel_')) {
          return storeCommand.handleDoneComponent(interaction);
        }

        // أزرار التحكم داخل التذكرة
        if (['ticket_claim', 'ticket_unclaim', 'ticket_remind', 'ticket_escalate', 'ticket_transcript', 'ticket_close'].includes(id)) {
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
      if (interaction.isAutocomplete()) return; // لا يوجد reply/followUp لهذا النوع من التفاعلات
      const errorPayload = { content: '⚠️ حدث خطأ غير متوقع أثناء تنفيذ هذا الإجراء.', ephemeral: true };
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(errorPayload).catch(() => {});
      } else {
        await interaction.reply(errorPayload).catch(() => {});
      }
    }
  }
};
