/**
 * handlers/permissions.js
 * ---------------------------------------------------------
 * التحقق من صلاحيات الإدارة لأوامر السلاش.
 *
 * ملاحظة مهمة: `setDefaultMemberPermissions` على مستوى تعريف الأمر
 * يضبط الصلاحية *الافتراضية* فقط - يمكن لمالك السيرفر تعديلها من
 * صفحة تكاملات ديسكورد (Integrations) ومنحها لأي شخص. لذلك كل أمر
 * إداري هنا يتحقق أيضاً برمجياً من رتبة الإدارة (staffRoleId) المضبوطة
 * في لوحة التحكم، أو من صلاحية ManageGuild كحد أدنى احتياطي.
 * ---------------------------------------------------------
 */

const { PermissionFlagsBits } = require('discord.js');
const db = require('../database/db');

/**
 * يتحقق إن كان العضو صاحب صلاحية إدارية (رتبة الفريق المضبوطة
 * في اللوحة، أو رتبة الإدارة العليا، أو صلاحية إدارة السيرفر).
 */
function isStaffMember(member, guildId) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;

  const settings = db.getGuildSettings(guildId);
  if (settings.staffRoleId && member.roles.cache.has(settings.staffRoleId)) return true;
  if (settings.higherStaffRoleId && member.roles.cache.has(settings.higherStaffRoleId)) return true;

  return false;
}

/**
 * Middleware-style helper: يُستدعى في بداية أي أمر سلاش إداري.
 * يعيد true إن كان مسموحاً بالمتابعة، وإلا يرد برسالة رفض ويعيد false.
 */
async function ensureStaff(interaction) {
  const member = interaction.member;
  if (!isStaffMember(member, interaction.guild.id)) {
    await interaction.reply({
      content: '⛔ هذا الأمر مخصص لفريق الإدارة فقط.',
      ephemeral: true
    });
    return false;
  }
  return true;
}

module.exports = { isStaffMember, ensureStaff };
