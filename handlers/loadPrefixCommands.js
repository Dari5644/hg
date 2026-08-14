/**
 * handlers/loadPrefixCommands.js
 * ---------------------------------------------------------
 * يحمّل كل ملفات الأوامر النصية من commands-prefix/ ويبني خريطة
 * تشمل الاسم الأساسي وكل الأسماء المستعارة (aliases) للوصول السريع.
 * ---------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');
const { Collection } = require('discord.js');

function loadPrefixCommands() {
  const dir = path.join(__dirname, '..', 'commands-prefix');
  const collection = new Collection();

  if (!fs.existsSync(dir)) return collection;

  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));
  for (const file of files) {
    const fullPath = path.join(dir, file);
    delete require.cache[require.resolve(fullPath)];
    const cmd = require(fullPath);

    if (!cmd.name || typeof cmd.execute !== 'function') continue;

    collection.set(cmd.name, cmd);
    (cmd.aliases || []).forEach(alias => collection.set(alias, cmd));
  }

  return collection;
}

module.exports = { loadPrefixCommands };
