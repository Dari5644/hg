/**
 * public/js/dashboard.js
 * ---------------------------------------------------------
 * منطق الواجهة: التبديل بين التبويبات، واستدعاء مساعد الذكاء
 * الاصطناعي عبر /api/ai/generate.
 * ---------------------------------------------------------
 */

document.addEventListener('DOMContentLoaded', () => {
  /* ----- التبويبات ----- */
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  /* ----- مساعد الذكاء الاصطناعي ----- */
  const generateBtn = document.getElementById('aiGenerateBtn');
  const applyBtn = document.getElementById('aiApplyBtn');
  const promptBox = document.getElementById('aiPrompt');
  const output = document.getElementById('aiOutput');
  const status = document.getElementById('aiStatus');

  let lastGeneratedCode = null;

  if (generateBtn) {
    generateBtn.addEventListener('click', async () => {
      const prompt = promptBox.value.trim();
      if (!prompt) return;

      generateBtn.disabled = true;
      applyBtn.disabled = true;
      status.textContent = '⏳ جاري توليد الكود...';
      output.textContent = '';

      try {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, apply: false, guildId: window.GUILD_ID })
        });
        const data = await res.json();

        if (!data.ok) {
          status.textContent = `❌ خطأ: ${data.error}`;
          if (data.code) output.textContent = data.code;
          return;
        }

        lastGeneratedCode = prompt;
        output.textContent = data.code;
        status.textContent = '✅ تم توليد الكود بنجاح. راجعه ثم اضغط "تطبيق ونشر الأمر".';
        applyBtn.disabled = false;
      } catch (err) {
        status.textContent = `❌ فشل الاتصال بالخادم: ${err.message}`;
      } finally {
        generateBtn.disabled = false;
      }
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', async () => {
      if (!lastGeneratedCode) return;
      applyBtn.disabled = true;
      status.textContent = '⏳ جاري الحفظ ونشر الأمر الجديد...';

      try {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: lastGeneratedCode, apply: true, guildId: window.GUILD_ID })
        });
        const data = await res.json();

        if (!data.ok) {
          status.textContent = `❌ فشل التطبيق: ${data.error}`;
          return;
        }

        status.textContent = `✅ تم حفظ الأمر (${data.fileName}) ونشر ${data.deployed.count} أمر بنجاح.`;
      } catch (err) {
        status.textContent = `❌ فشل الاتصال بالخادم: ${err.message}`;
      }
    });
  }

  /* ----- حاقن الأكواد اليدوي ----- */
  const injectBtn = document.getElementById('injectBtn');
  if (injectBtn) {
    injectBtn.addEventListener('click', async () => {
      const code = document.getElementById('injectCode').value.trim();
      const label = document.getElementById('injectLabel').value.trim();
      const injectStatus = document.getElementById('injectStatus');

      if (!code) return;
      if (!confirm('هذا الإجراء سينشئ ملف أمر جديد على الخادم فوراً. هل أنت متأكد من مصدر هذا الكود؟')) return;

      injectBtn.disabled = true;
      injectStatus.textContent = '⏳ جاري الحفظ والتطبيق...';

      try {
        const res = await fetch('/api/inject/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guildId: window.GUILD_ID, code, label })
        });
        const data = await res.json();

        if (!data.ok) {
          injectStatus.textContent = `❌ فشل: ${data.error}`;
          return;
        }

        injectStatus.textContent = `✅ تم حفظ الملف (${data.fileName}) ونشر ${data.deployed.count} أمر. سيظهر في سجل التدقيق بعد تحديث الصفحة.`;
      } catch (err) {
        injectStatus.textContent = `❌ فشل الاتصال بالخادم: ${err.message}`;
      } finally {
        injectBtn.disabled = false;
      }
    });
  }
});
