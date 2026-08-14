/**
 * handlers/welcomeCard.js
 * ---------------------------------------------------------
 * يولّد صورة ترحيب مخصصة (Welcome Card) تحتوي صورة العضو الشخصية،
 * اسمه، وعدد أعضاء السيرفر الحالي - باستخدام حزمة "canvas".
 *
 * ملاحظة: توليد الصور عبر canvas يتطلب مكتبات نظام أصلية (Cairo/Pango)
 * غير متوفرة دائماً في كل بيئة استضافة مجانية (مثل بعض إعدادات Replit
 * الافتراضية). لذلك تم تغليف كل شيء بمعالجة أخطاء آمنة: إن فشل توليد
 * الصورة لأي سبب، يعود النظام تلقائياً لإرسال Embed نصي عادي بدلاً
 * من تعطّل الحدث بالكامل.
 * ---------------------------------------------------------
 */

const { createCanvas, loadImage } = require('canvas');
const { AttachmentBuilder } = require('discord.js');

async function generateWelcomeCard(member) {
  const width = 1000;
  const height = 400;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // خلفية متدرجة داكنة (تناسب هوية MW3 Store الداكنة المستقبلية)
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#0b0e14');
  gradient.addColorStop(1, '#131c2b');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // إطار مزخرف
  ctx.strokeStyle = '#1abc9c';
  ctx.lineWidth = 6;
  ctx.strokeRect(15, 15, width - 30, height - 30);

  // صورة العضو (دائرية)
  try {
    const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256 });
    const avatar = await loadImage(avatarUrl);
    const avatarSize = 180;
    const ax = width / 2 - avatarSize / 2;
    const ay = 50;

    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2, true);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatar, ax, ay, avatarSize, avatarSize);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(width / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2, true);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1abc9c';
    ctx.stroke();
  } catch {
    // إن تعذر تحميل الصورة الشخصية، نتابع بدون رسمها
  }

  // النصوص (الاتجاه من اليمين لليسار غير مدعوم مباشرة في canvas، لذا
  // نستخدم اسم المستخدم بالإنجليزية/الرموز كما هو، والنص الثابت بالعربية)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e6e9f0';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`أهلاً بك ${member.user.username}`, width / 2, 280);

  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#8b93a7';
  ctx.fillText(`العضو رقم ${member.guild.memberCount} في ${member.guild.name}`, width / 2, 320);

  const buffer = canvas.toBuffer('image/png');
  return new AttachmentBuilder(buffer, { name: 'welcome-card.png' });
}

async function generateLeaveCard(member) {
  const width = 1000;
  const height = 400;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#1a0e0e');
  gradient.addColorStop(1, '#2b1313');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 6;
  ctx.strokeRect(15, 15, width - 30, height - 30);

  try {
    const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256 });
    const avatar = await loadImage(avatarUrl);
    const avatarSize = 180;
    const ax = width / 2 - avatarSize / 2;
    const ay = 50;

    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2, true);
    ctx.closePath();
    ctx.clip();
    ctx.filter = 'grayscale(60%)';
    ctx.drawImage(avatar, ax, ay, avatarSize, avatarSize);
    ctx.filter = 'none';
    ctx.restore();

    ctx.beginPath();
    ctx.arc(width / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2, true);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e74c3c';
    ctx.stroke();
  } catch {
    // نتابع بدون الصورة إن تعذر تحميلها
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e6e9f0';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`وداعاً ${member.user.username}`, width / 2, 280);

  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#a78b8b';
  ctx.fillText(`عدد الأعضاء الآن: ${member.guild.memberCount}`, width / 2, 320);

  const buffer = canvas.toBuffer('image/png');
  return new AttachmentBuilder(buffer, { name: 'leave-card.png' });
}

module.exports = { generateWelcomeCard, generateLeaveCard };
