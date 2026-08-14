/**
 * handlers/autoResponder.js
 * ---------------------------------------------------------
 * يراقب الرسائل ويرد تلقائياً عند تطابق كلمة مفتاحية مضبوطة
 * مسبقاً من لوحة التحكم (trigger -> reply).
 * ---------------------------------------------------------
 */

const db = require('../database/db');

function registerAutoResponder(client) {
  client.on('messageCreate', async (message) => {
    if (!message.guild || message.author.bot) return;

    const match = db.findAutoResponderMatch(message.guild.id, message.content);
    if (match) {
      message.reply(match.reply).catch(() => {});
    }
  });
}

module.exports = { registerAutoResponder };
