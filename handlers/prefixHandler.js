/**
 * handlers/prefixHandler.js
 * ---------------------------------------------------------
 * يراقب كل الرسائل، ويتحقق من بادئة السيرفر القابلة للتخصيص من
 * لوحة التحكم (settings.prefix)، ثم ينفّذ الأمر النصي المطابق.
 * متاحة لكل الأعضاء (خلافاً لأوامر السلاش المخصصة للإدارة).
 * ---------------------------------------------------------
 */

const db = require('../database/db');

function registerPrefixHandler(client) {
  client.on('messageCreate', async (message) => {
    if (!message.guild || message.author.bot) return;

    const settings = db.getGuildSettings(message.guild.id);
    const prefix = settings.prefix || '!';

    if (!message.content.startsWith(prefix)) return;

    const args = message.content.slice(prefix.length).trim().split(/\s+/);
    const commandName = args.shift().toLowerCase();
    if (!commandName) return;

    const command = client.prefixCommands.get(commandName);
    if (!command) return;

    try {
      await command.execute(message, args);
    } catch (err) {
      console.error(`❌ خطأ في تنفيذ الأمر النصي "${commandName}":`, err);
      message.reply('⚠️ حدث خطأ أثناء تنفيذ هذا الأمر.').catch(() => {});
    }
  });
}

module.exports = { registerPrefixHandler };
