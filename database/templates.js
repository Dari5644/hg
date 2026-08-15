/**
 * database/templates.js
 * ---------------------------------------------------------
 * القوالب الافتراضية لكل رسالة يرسلها البوت، بحيث يمكن للأدمن تعديل
 * أي منها من تبويب "قوالب الرسائل" في لوحة التحكم دون لمس الكود.
 *
 * كل قالب يحتوي: title, description, color (hex), imageUrl (اختياري)،
 * وبعض القوالب تحتوي أيضاً buttons: { customId: label } لتخصيص نص
 * أزرار التذكرة.
 *
 * المتغيرات المتاحة داخل title/description تُكتب بين قوسين معقوفين،
 * مثال: {user} {staff} {bundle} {color} {price} {ticketId} {section}
 * {membercount} {guildname} — ويتم استبدالها فعلياً عند الإرسال.
 * ---------------------------------------------------------
 */

const DEFAULT_TEMPLATES = {
  doneReceipt: {
    label: 'إيصال البيع (قناة السجلات)',
    title: '✅ عملية بيع جديدة',
    description: 'المشرف: {staff} I العميل: {customer} I الحزمة: {bundle} I اللون: {color} I السعر: {price}',
    color: '#2ecc71',
    imageUrl: null
  },
  doneDM: {
    label: 'رسالة الشكر الخاصة للعميل بعد الشراء',
    title: 'شكراً لتسوقك من MW3 Store 🛍️',
    description: 'تم تسليم طلبك بنجاح ({bundle}).\nنتمنى أن تكون تجربتك ممتازة معنا 🌟\n\nيرجى تقييم الخدمة من 1 إلى 5 نجوم بالضغط على الأزرار أدناه:',
    color: '#f1c40f',
    imageUrl: null
  },
  ratingThanks: {
    label: 'رسالة الشكر بعد التقييم',
    title: null,
    description: 'شكراً لك! تم تسجيل تقييمك: {stars}',
    color: '#f1c40f',
    imageUrl: null
  },
  ticketCreated: {
    label: 'رسالة فتح تذكرة جديدة',
    title: '🎫 تذكرة جديدة — {section}',
    description: 'مرحباً {customer} 👋\nالقسم: **{section}**\nسيقوم أحد أعضاء الفريق بالرد عليك قريباً.\n\nرتبة الإدارة: {staffrole} I العضو: {customer} I القسم: {section} I رقم التذكرة: #{ticketId}',
    color: '#1abc9c',
    imageUrl: null,
    buttons: {
      ticket_claim: 'استلام التذكرة',
      ticket_unclaim: 'إلغاء الاستلام',
      ticket_remind: 'تذكير المشرف',
      ticket_escalate: 'استدعاء رتبة أكبر',
      ticket_transcript: 'طلب نسخة',
      ticket_close: 'إغلاق التذكرة'
    }
  },
  ticketClaimed: {
    label: 'رسالة إشعار استلام التذكرة',
    title: null,
    description: '🙋 استلم {staff} هذه التذكرة.',
    color: '#2ecc71',
    imageUrl: null
  },
  ticketUnclaimed: {
    label: 'رسالة إشعار إلغاء الاستلام',
    title: null,
    description: '↩️ تم إلغاء استلام التذكرة من قبل {staff}.',
    color: '#95a5a6',
    imageUrl: null
  },
  ticketRemind: {
    label: 'رسالة تذكير المشرف المستلم',
    title: null,
    description: '🔔 تذكير لـ {staff}: يوجد رد بانتظارك في هذه التذكرة.',
    color: '#3498db',
    imageUrl: null
  },
  ticketEscalate: {
    label: 'رسالة استدعاء رتبة أكبر',
    title: null,
    description: '📢 تم استدعاء {staffrole} للمساعدة في هذه التذكرة بواسطة {staff}.',
    color: '#e67e22',
    imageUrl: null
  },
  ticketClosed: {
    label: 'رسالة سجل إغلاق التذكرة',
    title: '🔒 تم إغلاق تذكرة',
    description: 'صاحب التذكرة: {owner} I أُغلقت بواسطة: {staff} I النوع: {section}',
    color: '#e74c3c',
    imageUrl: null
  },
  welcomeCaption: {
    label: 'نص الترحيب الاحتياطي (إن تعذر توليد صورة الترحيب)',
    title: '👋 عضو جديد انضم إلينا!',
    description: 'أهلاً بك {customer} في **{guildname}**\nنتمنى لك إقامة طيبة معنا 🌟',
    color: '#2ecc71',
    imageUrl: null
  }
};

/**
 * يستبدل المتغيرات {var} في نص القالب بالقيم الفعلية الممرّرة.
 * أي متغير غير موجود في vars يُترك كما هو دون استبدال (للأمان).
 */
function substituteVars(text, vars) {
  if (!text) return text;
  return text.replace(/\{(\w+)\}/g, (match, key) => {
    const lower = key.toLowerCase();
    return Object.prototype.hasOwnProperty.call(vars, lower) ? vars[lower] : match;
  });
}

module.exports = { DEFAULT_TEMPLATES, substituteVars };
