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
      // ملاحظة: اختيار قسم من لوحة تذاكر ديناميكية (panel_select_<panelId>)
      // يُعالَج مباشرة داخل handlers/ticketPanels.js عبر مستمع منفصل،
      // حتى تبقى منطقياً مرتبطة بملف إدارة اللوحات الديناميكية.

      /* ================= الأزرار ================= */
      if (interaction.isButton()) {
        const id = interaction.customId;

        // أزرار تقييم النجوم (خاص العميل): rate_<saleId>_<stars>
        if (id.startsWith('rate_')) {
          return storeCommand.handleRatingButton(interaction);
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
      const errorPayload = { content: '⚠️ حدث خطأ غير متوقع أثناء تنفيذ هذا الإجراء.', ephemeral: true };
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(errorPayload).catch(() => {});
      } else {
        await interaction.reply(errorPayload).catch(() => {});
      }
    }
  }
};
