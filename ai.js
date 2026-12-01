/* Village AI assistant: free, no account. Answers from kb.txt (site content) and general knowledge. Nothing is stored. */
(function () {
  if (/admin\.html$/.test(location.pathname)) return;
  var API = "https://text.pollinations.ai/openai";
  var kb = "", hist = [], busy = false, last = 0;
  var fab = document.createElement("button");
  fab.className = "ai-fab"; fab.type = "button"; fab.setAttribute("aria-label", "اسأل مساعد برطباط");
  fab.innerHTML = '<span aria-hidden="true">✨</span> اسأل برطباط';
  var box = document.createElement("div");
  box.className = "ai-box"; box.hidden = true;
  box.innerHTML = '<div class="ai-head"><b>مساعد برطباط الذكي</b><button type="button" class="ai-x" aria-label="إغلاق">×</button></div>' +
    '<div class="ai-msgs" id="ai-msgs" role="log" aria-live="polite"></div>' +
    '<p class="ai-note">ذكاء اصطناعي وممكن يغلط. لأي حاجة مهمة اتأكد، أو ابعت رسالة للإدارة من صفحة <a href="contact.html">تواصل</a>.</p>' +
    '<form class="ai-form" id="ai-form"><input id="ai-in" type="text" maxlength="400" autocomplete="off" placeholder="اسأل عن البلد أو الصفحة أو أي حاجة" required><button class="btn gold" type="submit">إرسال</button></form>';
  document.body.appendChild(fab); document.body.appendChild(box);
  var msgs = box.querySelector("#ai-msgs"), form = box.querySelector("#ai-form"), inp = box.querySelector("#ai-in");
  function add(role, text) {
    var d = document.createElement("div"); d.className = "ai-m " + (role === "user" ? "me" : "bot"); d.textContent = text;
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
  }
  var opened = false;
  fab.addEventListener("click", function () {
    box.hidden = !box.hidden;
    if (!box.hidden && !opened) {
      opened = true;
      add("bot", "أهلًا بيك في برطباط نيوز! اسألني عن البلد أو أخبار الصفحة أو أي معلومة عامة، وهرد عليك على طول.");
      fetch("kb.txt?v=" + Date.now()).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) { kb = t; }).catch(function () {});
    }
    if (!box.hidden) inp.focus();
  });
  box.querySelector(".ai-x").addEventListener("click", function () { box.hidden = true; });
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = inp.value.trim(); if (!q || busy) return;
    if (Date.now() - last < 2500) return;
    last = Date.now(); busy = true; inp.value = ""; add("user", q);
    var wait = add("bot", "بفكر...");
    var sys = "أنت مساعد موقع «برطباط نيوز»، موقع صفحة أخبار قرية برطباط (مركز مغاغة، محافظة المنيا، مصر). رد بالعربية المصرية البسيطة بأسلوب ودود ومختصر. " +
      "لما السؤال عن البلد أو الصفحة أو الموقع، اعتمد فقط على المعلومات المكتوبة في الملف التالي، ولو المعلومة مش موجودة فيه قول بصراحة إنك مش متأكد وإن الأفضل يبعت رسالة للإدارة من صفحة تواصل، ومتألفش أسماء أو أرقام أو أحداث. " +
      "لأي سؤال عام تاني جاوب بمعلوماتك العامة، وانبه لو مش متأكد. لا تساعد في أي حاجة مؤذية أو مسيئة ولا تدّع إنك إنسان. للمسائل الطبية أو القانونية انصح بسؤال مختص.\n\nمعلومات الموقع:\n" + kb;
    hist.push({ role: "user", content: q }); hist = hist.slice(-8);
    var ctl = new AbortController(); var tm = setTimeout(function () { ctl.abort(); }, 45000);
    fetch(API, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal,
      body: JSON.stringify({ model: "openai-fast", messages: [{ role: "system", content: sys }].concat(hist) }) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var a = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || "").trim();
        if (!a) throw new Error("empty");
        wait.textContent = a; hist.push({ role: "assistant", content: a });
      })
      .catch(function () { wait.textContent = "معلش، المساعد مش متاح دلوقتي. جرب بعد شوية أو ابعت رسالة للإدارة من صفحة تواصل."; hist.pop(); })
      .then(function () { clearTimeout(tm); busy = false; msgs.scrollTop = msgs.scrollHeight; });
  });
})();
