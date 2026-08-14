/**
 * dashboard/server.js
 * ---------------------------------------------------------
 * لوحة تحكم الويب الكاملة (Express + EJS):
 * تسجيل دخول بسيط، التحكم بالبوت (اسم/صورة/حالة)، إعدادات القنوات
 * والأدوار، الردود التلقائية، الحظر/التايم أوت، عارض السجلات،
 * ومساعد الأكواد بالذكاء الاصطناعي.
 * ---------------------------------------------------------
 */

const path = require('path');
const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const multer = require('multer');
const fs = require('fs');

const aiAssistant = require('./aiAssistant');
const { reloadAndRedeploy } = require('../handlers/loadCommands');

const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

function requireAuth(req, res, next) {
  if (req.session && req.session.loggedIn) return next();
  return res.redirect('/login');
}

module.exports = function createDashboard(client, db) {
  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(bodyParser.urlencoded({ extended: true }));
  app.use(bodyParser.json());
  app.use(session({
    secret: process.env.SESSION_SECRET || 'mw3-store-fallback-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8 } // 8 ساعات
  }));

  app.get('/health', (req, res) => res.status(200).send('ok'));

  /* ===================== تسجيل الدخول ===================== */
  app.get('/login', (req, res) => {
    res.render('login', { error: null });
  });

  app.post('/login', (req, res) => {
    const { username, password } = req.body;
    const validUser = process.env.DASHBOARD_USERNAME || 'admin';
    const validPass = process.env.DASHBOARD_PASSWORD || 'admin';

    if (username === validUser && password === validPass) {
      req.session.loggedIn = true;
      return res.redirect('/');
    }
    return res.render('login', { error: 'بيانات الدخول غير صحيحة' });
  });

  app.post('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
  });

  /* ===================== الصفحة الرئيسية: قائمة السيرفرات ===================== */
  app.get('/', requireAuth, (req, res) => {
    const guilds = client.guilds.cache.map(g => ({
      id: g.id,
      name: g.name,
      memberCount: g.memberCount,
      iconURL: g.iconURL()
    }));

    res.render('dashboard', {
      guilds,
      botTag: client.user ? client.user.tag : '...',
      botAvatar: client.user ? client.user.displayAvatarURL() : null
    });
  });

  /* ===================== صفحة إعدادات سيرفر معيّن ===================== */
  app.get('/guild/:id', requireAuth, (req, res) => {
    const guild = client.guilds.cache.get(req.params.id);
    if (!guild) return res.status(404).send('السيرفر غير موجود أو البوت غير منضم إليه');

    const settings = db.getGuildSettings(guild.id);
    const channels = guild.channels.cache
      .filter(c => c.isTextBased() && !c.isThread())
      .map(c => ({ id: c.id, name: c.name }));
    const voiceChannels = []; // محجوزة لتوسعات مستقبلية
    const categories = guild.channels.cache.filter(c => c.type === 4).map(c => ({ id: c.id, name: c.name }));
    const roles = guild.roles.cache
      .filter(r => r.id !== guild.id)
      .sort((a, b) => b.position - a.position)
      .map(r => ({ id: r.id, name: r.name }));

    const autoResponders = db.getAutoResponders(guild.id);
    const sales = db.getSalesByGuild(guild.id).slice(-20).reverse();
    const leaderboard = db.getStaffLeaderboard(guild.id).slice(0, 5);
    const members = guild.members.cache
      .filter(m => !m.user.bot)
      .map(m => ({ id: m.id, tag: m.user.tag, avatar: m.user.displayAvatarURL() }))
      .slice(0, 50);

    res.render('guild', {
      guild: { id: guild.id, name: guild.name, iconURL: guild.iconURL() },
      settings,
      channels,
      categories,
      roles,
      autoResponders,
      sales,
      leaderboard,
      members,
      geminiEnabled: !!process.env.GEMINI_API_KEY
    });
  });

  /* ===================== تحديث الإعدادات العامة ===================== */
  app.post('/guild/:id/settings', requireAuth, async (req, res) => {
    const guild = client.guilds.cache.get(req.params.id);
    if (!guild) return res.status(404).send('السيرفر غير موجود');

    const {
      prefix, logChannelId, feedbackChannelId, ticketCategoryId, ticketLogChannelId,
      customerRoleId, welcomeChannelId, joinLogChannelId, staffRoleId, taxRate,
      azkarEnabled, azkarChannelId, botName, botStatus
    } = req.body;

    db.updateGuildSettings(guild.id, {
      prefix, logChannelId, feedbackChannelId, ticketCategoryId, ticketLogChannelId,
      customerRoleId, welcomeChannelId, joinLogChannelId, staffRoleId,
      taxRate: Number(taxRate) || 0,
      azkarEnabled: azkarEnabled === 'on',
      azkarChannelId
    });

    // تغيير اسم/حالة البوت مباشرة إن طُلب ذلك (على مستوى الحساب بالكامل)
    if (botName && client.user && client.user.username !== botName) {
      await client.user.setUsername(botName).catch(() => {});
    }
    if (botStatus) {
      await client.user.setPresence({ status: botStatus }).catch(() => {});
    }

    res.redirect(`/guild/${guild.id}?saved=1`);
  });

  /* ===================== رفع صورة/شعار البوت ===================== */
  app.post('/guild/:id/upload-avatar', requireAuth, upload.single('avatar'), async (req, res) => {
    if (!req.file) return res.redirect(`/guild/${req.params.id}`);

    const fileUrl = `/uploads/${req.file.filename}`;
    db.updateGuildSettings(req.params.id, { botAvatarUrl: fileUrl });

    // تطبيق الصورة فعلياً على حساب البوت (على مستوى الحساب بالكامل وليس السيرفر فقط)
    await client.user.setAvatar(path.join(UPLOADS_DIR, req.file.filename)).catch(err => {
      console.error('❌ فشل تحديث صورة البوت:', err.message);
    });

    res.redirect(`/guild/${req.params.id}?avatarUpdated=1`);
  });

  /* ===================== الردود التلقائية ===================== */
  app.post('/guild/:id/autoresponder', requireAuth, (req, res) => {
    const { trigger, reply } = req.body;
    if (trigger && reply) db.addAutoResponder(req.params.id, trigger, reply);
    res.redirect(`/guild/${req.params.id}`);
  });

  app.post('/guild/:id/autoresponder/:aid/delete', requireAuth, (req, res) => {
    db.removeAutoResponder(req.params.id, req.params.aid);
    res.redirect(`/guild/${req.params.id}`);
  });

  /* ===================== إدارة الأعضاء: حظر / تايم أوت ===================== */
  app.post('/guild/:id/moderate', requireAuth, async (req, res) => {
    const guild = client.guilds.cache.get(req.params.id);
    const { userId, action, minutes, reason } = req.body;
    if (!guild || !userId) return res.redirect(`/guild/${req.params.id}`);

    try {
      if (action === 'ban') {
        await guild.members.ban(userId, { reason: reason || 'عبر لوحة التحكم' });
      } else if (action === 'timeout') {
        const member = await guild.members.fetch(userId);
        await member.timeout((Number(minutes) || 5) * 60 * 1000, reason || 'عبر لوحة التحكم');
      } else if (action === 'unban') {
        await guild.members.unban(userId).catch(() => {});
      }
    } catch (err) {
      console.error('❌ خطأ أثناء تنفيذ إجراء الإشراف من اللوحة:', err.message);
    }

    res.redirect(`/guild/${req.params.id}?modDone=1`);
  });

  /* ===================== مساعد الأكواد بالذكاء الاصطناعي ===================== */
  app.post('/api/ai/generate', requireAuth, async (req, res) => {
    try {
      const { prompt, apply } = req.body;
      if (!prompt || !prompt.trim()) {
        return res.status(400).json({ ok: false, error: 'الرجاء إدخال طلب نصي.' });
      }

      const code = await aiAssistant.generateCommandCode(prompt);
      const syntaxCheck = aiAssistant.validateSyntax(code);

      if (!syntaxCheck.valid) {
        return res.status(422).json({ ok: false, error: `الكود المولَّد يحتوي خطأ برمجي: ${syntaxCheck.error}`, code });
      }

      if (apply) {
        const fileName = aiAssistant.saveGeneratedCommand(code, prompt.slice(0, 20));
        const result = await reloadAndRedeploy(client);
        return res.json({ ok: true, code, applied: true, fileName, deployed: result });
      }

      return res.json({ ok: true, code, applied: false });
    } catch (err) {
      console.error('❌ خطأ مساعد الذكاء الاصطناعي:', err);
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  /* ===================== 404 ===================== */
  app.use((req, res) => res.status(404).send('الصفحة غير موجودة'));

  return app;
};
