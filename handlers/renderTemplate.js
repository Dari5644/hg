/**
 * handlers/renderTemplate.js
 * ---------------------------------------------------------
 * يحوّل قالب رسالة مخزّن (عنوان/وصف/لون/صورة) إلى EmbedBuilder فعلي
 * بعد استبدال المتغيرات، ويوفّر أيضاً دالة لجلب نص زر مخصص من القالب.
 * ---------------------------------------------------------
 */

const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');
const { substituteVars } = require('../database/templates');

/**
 * يبني EmbedBuilder من قالب مخزَّن باسم templateKey، بعد استبدال
 * المتغيرات الممرَّرة في vars (بدون الأقواس، مثال: { user: '<@123>' }).
 * إن كان عنوان القالب فارغاً (null) يُنشأ Embed بدون عنوان (رسالة وصف فقط).
 */
function renderTemplateEmbed(guildId, templateKey, vars = {}) {
  const template = db.getMessageTemplate(guildId, templateKey);
  if (!template) return null;

  const embed = new EmbedBuilder().setColor(template.color || '#1abc9c');
  if (template.title) embed.setTitle(substituteVars(template.title, vars));
  if (template.description) embed.setDescription(substituteVars(template.description, vars));
  if (template.imageUrl) embed.setImage(template.imageUrl);

  return embed;
}

/**
 * يعيد نص محتوى بسيط (بدون Embed) بعد استبدال المتغيرات - يُستخدم
 * للرسائل القصيرة مثل إشعارات استلام/تذكير التذاكر التي تُرسل كنص عادي.
 */
function renderTemplateText(guildId, templateKey, vars = {}) {
  const template = db.getMessageTemplate(guildId, templateKey);
  if (!template || !template.description) return '';
  return substituteVars(template.description, vars);
}

/**
 * يعيد نص زر مخصص من قالب يحتوي buttons، أو النص الافتراضي إن لم يُخصَّص.
 */
function getButtonLabel(guildId, templateKey, buttonId, fallback) {
  const template = db.getMessageTemplate(guildId, templateKey);
  if (template && template.buttons && template.buttons[buttonId]) {
    return template.buttons[buttonId];
  }
  return fallback;
}

module.exports = { renderTemplateEmbed, renderTemplateText, getButtonLabel };
