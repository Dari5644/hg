/**
 * database/db.js
 * ---------------------------------------------------------
 * طبقة قاعدة البيانات الأساسية للمشروع (MW3 Store)
 * تستخدم lowdb لتخزين البيانات في ملف JSON محلي بشكل متزامن،
 * وهي كافية لبوت متوسط الحجم ويمكن استبدالها لاحقاً بـ sqlite3
 * دون تغيير الواجهة (API) المستخدمة في باقي الملفات.
 * ---------------------------------------------------------
 */

const path = require('path');
const fs = require('fs');
const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const { DEFAULT_TEMPLATES } = require('./templates');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const adapter = new FileSync(path.join(DATA_DIR, 'db.json'));
const db = low(adapter);

// البنية الافتراضية لقاعدة البيانات عند أول تشغيل
db.defaults({
  // إعدادات كل سيرفر (يمكن دعم أكثر من سيرفر عبر guildId كمفتاح)
  guildSettings: {},

  // سجل المبيعات / عمليات /done
  sales: [],

  // التذاكر النشطة والمغلقة
  tickets: [],

  // الردود التلقائية: [{ guildId, trigger, reply }]
  autoResponders: [],

  // المستخدمون الممنوعون من فتح تذاكر
  ticketBans: [],

  // تقييمات العملاء (نجوم)
  reviews: [],

  // سجل الإداريين الذين استلموا تذاكر (للإحصائيات)
  claims: [],

  // طلبات التوظيف / التقديمات
  applications: [],

  // الحزم (Bundles) القابلة للبيع - يديرها الأدمن من اللوحة
  bundles: [],

  // الألوان (Colors) القابلة للاختيار عند البيع
  colors: [],

  // لوحات التذاكر الديناميكية: كل لوحة تحتوي عدة أقسام (select menu options)
  // شكل العنصر: { id, guildId, panelChannelId, panelTitle, panelDescription, panelImageUrl, sections: [...] }
  ticketPanels: [],

  // نظام الاقتصاد: رصيد كل عضو { guildId, userId, balance }
  economyBalances: [],

  // آخر مرة طالب فيها العضو بمكافأته اليومية { guildId, userId, lastClaim }
  dailyClaims: [],

  // سجل تدقيق لأكواد الأوامر المُضافة يدوياً أو عبر الذكاء الاصطناعي
  injectedCommandsLog: [],

  // قوالب الرسائل القابلة للتخصيص من اللوحة (نص/لون/صورة لكل رسالة يرسلها البوت)
  messageTemplates: {}
}).write();

/* ============================================================
 * دوال مساعدة للإعدادات الخاصة بكل سيرفر (Guild Settings)
 * ============================================================ */

const DEFAULT_GUILD_SETTINGS = {
  prefix: '!',
  botName: null,
  botAvatarUrl: null,
  logChannelId: null,
  feedbackChannelId: null,
  ticketCategoryId: null,
  ticketLogChannelId: null,
  customerRoleId: null,
  welcomeChannelId: null,
  joinLogChannelId: null,
  staffRoleId: null,
  higherStaffRoleId: null, // رتبة الإدارة العليا - تُستخدم في زر "استدعاء رتبة أكبر"
  taxRate: 0, // نسبة الضريبة % تُستخدم في أمر tax
  dailyRewardAmount: 50, // قيمة المكافأة اليومية في نظام الاقتصاد
  azkarEnabled: true,
  azkarChannelId: null
};

function getGuildSettings(guildId) {
  let settings = db.get('guildSettings').get(guildId).value();
  if (!settings) {
    settings = { ...DEFAULT_GUILD_SETTINGS };
    db.get('guildSettings').set(guildId, settings).write();
  }
  return settings;
}

function updateGuildSettings(guildId, partialSettings) {
  const current = getGuildSettings(guildId);
  const updated = { ...current, ...partialSettings };
  db.get('guildSettings').set(guildId, updated).write();
  return updated;
}

/* ============================================================
 * دوال المبيعات (Sales) - تُستخدم من أمر /done ولوحة الإحصائيات
 * ============================================================ */

function addSale({ guildId, staffId, customerId, bundle, color, price }) {
  const sale = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    guildId,
    staffId,
    customerId,
    bundle,
    color,
    price: price || 0,
    createdAt: new Date().toISOString()
  };
  db.get('sales').push(sale).write();
  return sale;
}

function getSalesByGuild(guildId) {
  return db.get('sales').filter({ guildId }).value();
}

function getStaffLeaderboard(guildId) {
  const sales = getSalesByGuild(guildId);
  const counts = {};
  for (const sale of sales) {
    counts[sale.staffId] = (counts[sale.staffId] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([staffId, total]) => ({ staffId, total }))
    .sort((a, b) => b.total - a.total);
}

function getBundleLeaderboard(guildId) {
  const sales = getSalesByGuild(guildId);
  const counts = {};
  for (const sale of sales) {
    counts[sale.bundle] = (counts[sale.bundle] || 0) + 1;
  }
  return Object.entries(counts)
    .map(([bundle, total]) => ({ bundle, total }))
    .sort((a, b) => b.total - a.total);
}

function getCustomerHistory(guildId, customerId) {
  return db.get('sales')
    .filter({ guildId, customerId })
    .sortBy('createdAt')
    .reverse()
    .value();
}

/* ============================================================
 * دوال التذاكر (Tickets)
 * ============================================================ */

function createTicket({ guildId, channelId, ownerId, topic }) {
  const ticket = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    guildId,
    channelId,
    ownerId,
    topic: topic || 'عام',
    status: 'open', // open | claimed | closed
    claimedBy: null,
    addedUsers: [],
    createdAt: new Date().toISOString(),
    closedAt: null,
    transcript: []
  };
  db.get('tickets').push(ticket).write();
  return ticket;
}

function getTicketByChannel(channelId) {
  return db.get('tickets').find({ channelId }).value();
}

function updateTicket(channelId, partial) {
  db.get('tickets').find({ channelId }).assign(partial).write();
  return getTicketByChannel(channelId);
}

function appendTranscriptLine(channelId, line) {
  const ticket = getTicketByChannel(channelId);
  if (!ticket) return null;
  ticket.transcript.push(line);
  db.get('tickets').find({ channelId }).assign({ transcript: ticket.transcript }).write();
  return ticket;
}

function isTicketBanned(guildId, userId) {
  return !!db.get('ticketBans').find({ guildId, userId }).value();
}

function setTicketBan(guildId, userId, banned) {
  if (banned) {
    if (!isTicketBanned(guildId, userId)) {
      db.get('ticketBans').push({ guildId, userId, bannedAt: new Date().toISOString() }).write();
    }
  } else {
    db.get('ticketBans').remove({ guildId, userId }).write();
  }
}

/* ============================================================
 * الردود التلقائية (Auto Responders)
 * ============================================================ */

function addAutoResponder(guildId, trigger, reply) {
  const entry = { id: Date.now().toString(36), guildId, trigger: trigger.toLowerCase(), reply };
  db.get('autoResponders').push(entry).write();
  return entry;
}

function removeAutoResponder(guildId, id) {
  db.get('autoResponders').remove({ guildId, id }).write();
}

function getAutoResponders(guildId) {
  return db.get('autoResponders').filter({ guildId }).value();
}

function findAutoResponderMatch(guildId, content) {
  const responders = getAutoResponders(guildId);
  const lower = content.toLowerCase();
  return responders.find(r => lower.includes(r.trigger));
}

/* ============================================================
 * التقييمات (Reviews)
 * ============================================================ */

function addReview({ guildId, customerId, staffId, stars, comment }) {
  const review = {
    id: Date.now().toString(36),
    guildId,
    customerId,
    staffId,
    stars,
    comment: comment || null,
    createdAt: new Date().toISOString()
  };
  db.get('reviews').push(review).write();
  return review;
}

function getReviewsForStaff(guildId, staffId) {
  return db.get('reviews').filter({ guildId, staffId }).value();
}

/* ============================================================
 * طلبات التوظيف (Applications)
 * ============================================================ */

function addApplication({ guildId, userId, answers }) {
  const app = {
    id: Date.now().toString(36),
    guildId,
    userId,
    answers,
    status: 'pending', // pending | accepted | rejected | blacklisted
    createdAt: new Date().toISOString()
  };
  db.get('applications').push(app).write();
  return app;
}

function updateApplication(id, status) {
  db.get('applications').find({ id }).assign({ status }).write();
  return db.get('applications').find({ id }).value();
}

/* ============================================================
 * الحزم والألوان (Bundles & Colors) - إدارة كاملة من اللوحة
 * ============================================================ */

function addBundle(guildId, { name, description, price, imageUrl }) {
  const bundle = {
    id: Date.now().toString(36),
    guildId,
    name,
    description: description || null,
    price: Number(price) || 0,
    imageUrl: imageUrl || null
  };
  db.get('bundles').push(bundle).write();
  return bundle;
}
function getBundles(guildId) {
  return db.get('bundles').filter({ guildId }).value();
}
function updateBundle(id, partial) {
  db.get('bundles').find({ id }).assign(partial).write();
}
function removeBundle(guildId, id) {
  db.get('bundles').remove({ guildId, id }).write();
}

function addColor(guildId, { name, price, imageUrl, hex }) {
  const color = {
    id: Date.now().toString(36),
    guildId,
    name,
    price: Number(price) || 0,
    imageUrl: imageUrl || null,
    hex: hex || null
  };
  db.get('colors').push(color).write();
  return color;
}
function getColors(guildId) {
  return db.get('colors').filter({ guildId }).value();
}
function updateColor(id, partial) {
  db.get('colors').find({ id }).assign(partial).write();
}
function removeColor(guildId, id) {
  db.get('colors').remove({ guildId, id }).write();
}

/* ============================================================
 * لوحات التذاكر الديناميكية (Dynamic Ticket Panels)
 * ============================================================ */

function createTicketPanel({ guildId, panelChannelId, panelTitle, panelDescription, panelImageUrl }) {
  const panel = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    guildId,
    panelChannelId: panelChannelId || null,
    panelTitle: panelTitle || 'نظام الدعم والتذاكر',
    panelDescription: panelDescription || 'اختر نوع طلبك من القائمة أدناه',
    panelImageUrl: panelImageUrl || null,
    sections: [], // { id, label, emoji, description, categoryId, staffRoleId }
    messageId: null
  };
  db.get('ticketPanels').push(panel).write();
  return panel;
}
function getTicketPanels(guildId) {
  return db.get('ticketPanels').filter({ guildId }).value();
}
function getTicketPanel(panelId) {
  return db.get('ticketPanels').find({ id: panelId }).value();
}
function updateTicketPanel(panelId, partial) {
  db.get('ticketPanels').find({ id: panelId }).assign(partial).write();
  return getTicketPanel(panelId);
}
function removeTicketPanel(guildId, panelId) {
  db.get('ticketPanels').remove({ guildId, id: panelId }).write();
}
function addPanelSection(panelId, section) {
  const panel = getTicketPanel(panelId);
  if (!panel) return null;
  const entry = { id: Date.now().toString(36), ...section };
  panel.sections.push(entry);
  db.get('ticketPanels').find({ id: panelId }).assign({ sections: panel.sections }).write();
  return entry;
}
function removePanelSection(panelId, sectionId) {
  const panel = getTicketPanel(panelId);
  if (!panel) return null;
  const sections = panel.sections.filter(s => s.id !== sectionId);
  db.get('ticketPanels').find({ id: panelId }).assign({ sections }).write();
}
function findPanelSection(panelId, sectionId) {
  const panel = getTicketPanel(panelId);
  if (!panel) return null;
  return panel.sections.find(s => s.id === sectionId) || null;
}

/* ============================================================
 * نظام الاقتصاد (Economy / Daily Rewards)
 * ============================================================ */

function getBalance(guildId, userId) {
  const entry = db.get('economyBalances').find({ guildId, userId }).value();
  return entry ? entry.balance : 0;
}
function addBalance(guildId, userId, amount) {
  const entry = db.get('economyBalances').find({ guildId, userId }).value();
  if (entry) {
    db.get('economyBalances').find({ guildId, userId }).assign({ balance: entry.balance + amount }).write();
  } else {
    db.get('economyBalances').push({ guildId, userId, balance: amount }).write();
  }
  return getBalance(guildId, userId);
}
function getEconomyLeaderboard(guildId) {
  return db.get('economyBalances').filter({ guildId }).sortBy('balance').reverse().value();
}
function canClaimDaily(guildId, userId) {
  const entry = db.get('dailyClaims').find({ guildId, userId }).value();
  if (!entry) return true;
  return Date.now() - new Date(entry.lastClaim).getTime() >= 24 * 60 * 60 * 1000;
}
function setDailyClaimed(guildId, userId) {
  const entry = db.get('dailyClaims').find({ guildId, userId }).value();
  if (entry) {
    db.get('dailyClaims').find({ guildId, userId }).assign({ lastClaim: new Date().toISOString() }).write();
  } else {
    db.get('dailyClaims').push({ guildId, userId, lastClaim: new Date().toISOString() }).write();
  }
}

/* ============================================================
 * سجل تدقيق حقن الأكواد (Injected Commands Audit Log)
 * ============================================================ */

function logInjectedCommand({ guildId, actorId, source, fileName, promptOrCode }) {
  const entry = {
    id: Date.now().toString(36),
    guildId,
    actorId,
    source, // 'manual' | 'ai'
    fileName,
    promptOrCode: (promptOrCode || '').slice(0, 2000),
    createdAt: new Date().toISOString()
  };
  db.get('injectedCommandsLog').push(entry).write();
  return entry;
}
function getInjectedCommandsLog(guildId) {
  return db.get('injectedCommandsLog').filter({ guildId }).sortBy('createdAt').reverse().value();
}

/* ============================================================
 * قوالب الرسائل القابلة للتخصيص (Message Templates)
 * ============================================================ */

function getMessageTemplate(guildId, key) {
  const stored = db.get('messageTemplates').get(guildId).get(key).value();
  const fallback = DEFAULT_TEMPLATES[key];
  if (!fallback) return stored || null;
  return { ...fallback, ...(stored || {}) };
}

function getAllMessageTemplates(guildId) {
  const stored = db.get('messageTemplates').get(guildId).value() || {};
  const result = {};
  for (const key of Object.keys(DEFAULT_TEMPLATES)) {
    result[key] = { ...DEFAULT_TEMPLATES[key], ...(stored[key] || {}) };
  }
  return result;
}

function updateMessageTemplate(guildId, key, partial) {
  if (!db.get('messageTemplates').has(guildId).value()) {
    db.get('messageTemplates').set(guildId, {}).write();
  }
  const current = db.get('messageTemplates').get(guildId).get(key).value() || {};
  db.get('messageTemplates').get(guildId).set(key, { ...current, ...partial }).write();
  return getMessageTemplate(guildId, key);
}

module.exports = {
  raw: db,
  getGuildSettings,
  updateGuildSettings,
  addSale,
  getSalesByGuild,
  getStaffLeaderboard,
  getBundleLeaderboard,
  getCustomerHistory,
  createTicket,
  getTicketByChannel,
  updateTicket,
  appendTranscriptLine,
  isTicketBanned,
  setTicketBan,
  addAutoResponder,
  removeAutoResponder,
  getAutoResponders,
  findAutoResponderMatch,
  addReview,
  getReviewsForStaff,
  addApplication,
  updateApplication,
  addBundle,
  getBundles,
  updateBundle,
  removeBundle,
  addColor,
  getColors,
  updateColor,
  removeColor,
  createTicketPanel,
  getTicketPanels,
  getTicketPanel,
  updateTicketPanel,
  removeTicketPanel,
  addPanelSection,
  removePanelSection,
  findPanelSection,
  getBalance,
  addBalance,
  getEconomyLeaderboard,
  canClaimDaily,
  setDailyClaimed,
  logInjectedCommand,
  getInjectedCommandsLog,
  getMessageTemplate,
  getAllMessageTemplates,
  updateMessageTemplate
};
