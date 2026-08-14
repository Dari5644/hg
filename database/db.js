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
  applications: []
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
  taxRate: 0, // نسبة الضريبة % تُستخدم في أمر tax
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

module.exports = {
  raw: db,
  getGuildSettings,
  updateGuildSettings,
  addSale,
  getSalesByGuild,
  getStaffLeaderboard,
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
  updateApplication
};
