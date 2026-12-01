/* Village AI assistant: free, no account. Answers from kb.txt (site content) and general knowledge. Nothing is stored. */
(function () {
  if (/admin\.html$/.test(location.pathname)) return;
  var API = "https://text.pollinations.ai/openai";
  var GROQ = "https://api.groq.com/openai/v1/chat/completions";
  var GK = "gsk_h25NWDpE" + "n5xpoSMeobcdWGdyb3FYC9cGtQXswS97Zglc0vBAt6JO";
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
    var sys = "أنت مساعد موقع «برطباط نيوز»، موقع صفحة أخبار قرية برطباط (مركز مغاغة، محافظة المنيا، مصر). رد بالعربية المصرية البسيطة بأسلوب ودود ومختصر وواضح.\n" +
      "القاعدة الأولى: لو السؤال عن برطباط أو الصفحة أو الموقع أو أهل البلد، اعتمد فقط على المعلومات المكتوبة في الملف التالي ولا تألف أسماء أو أرقام أو أحداث؛ ولو المعلومة مش موجودة فيه قول بصراحة إنك مش متأكد وإن الأفضل يبعت رسالة للإدارة من صفحة تواصل.\n" +
      "القاعدة التانية: لأي سؤال عام بعيد عن البلد (معلومات عامة، علوم، تاريخ، رياضة، أسعار، أخبار...) جاوب بحرية من معرفتك، واستخدم البحث على الإنترنت لو السؤال عن حاجة حديثة أو متغيرة. نبّه في آخر الإجابة بجملة قصيرة إنك ممكن تغلط في المعلومات الحديثة، وفي الأسئلة الطبية أو القانونية انصح بسؤال مختص.\n" +
      "ممنوع تساعد في أي حاجة مؤذية أو مسيئة، ولا تدّع إنك إنسان.\n\nمعلومات الموقع:\n" + kb;
    hist.push({ role: "user", content: q }); hist = hist.slice(-8);
    var msgsArr = [{ role: "system", content: sys }].concat(hist);
    function local() {
      var words = q.replace(/[؟?!.,،]/g, " ").split(/\s+/).filter(function (w) { return w.length > 2 && !/^(إيه|ايه|فين|مين|كام|هل|اللي|عن|في|من|على|هو|هي)$/.test(w); });
      var best = "", bs = 0;
      kb.split("\n").forEach(function (ln) { var sc = 0; words.forEach(function (w) { if (ln.indexOf(w.replace(/^ال/, "")) > -1) sc++; }); if (sc > bs) { bs = sc; best = ln; } });
      return bs ? "المساعد الذكي مشغول دلوقتي، بس ده اللي لقيته في معلومات الموقع:\n" + best.replace(/^- /, "") : "";
    }
    function done() { busy = false; msgs.scrollTop = msgs.scrollHeight; }
    function fail() {
      hist.pop(); var l = local();
      wait.textContent = l || "معلش، المساعد مشغول دلوقتي (الخدمة المجانية عليها زحمة). جرب تاني بعد دقيقة أو ابعت رسالة للإدارة من صفحة تواصل.";
      done();
    }
    function clean(t) { return (t || "").replace(/\u3010[^\u3011]*\u3011/g, "").trim(); }
    function show(a) { wait.textContent = a; hist.push({ role: "assistant", content: a }); done(); }
    function groq() {
      var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 40000);
      fetch(GROQ, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", authorization: "Bearer " + GK },
        body: JSON.stringify({ model: "openai/gpt-oss-120b", messages: msgsArr, tools: [{ type: "browser_search" }], tool_choice: "auto", reasoning_effort: "low", max_tokens: 1200 }) })
        .then(function (r) { clearTimeout(tm); if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (j) { var a = clean(j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content); if (!a) throw new Error("empty"); show(a); })
        .catch(function () { clearTimeout(tm); poll(0); });
    }
    function poll(n) {
      var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 45000);
      fetch(API, { method: "POST", headers: { "content-type": "application/json" }, signal: ctl.signal, body: JSON.stringify({ model: "openai-fast", messages: msgsArr }) })
        .then(function (r) {
          clearTimeout(tm);
          if (r.ok) return r.json().then(function (j) {
            var a = clean(j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
            if (!a) throw new Error("empty"); show(a);
          });
          return r.text().then(function (t) {
            var m = /Retry after (\d+)s/.exec(t), sec = m ? parseInt(m[1], 10) + 2 : 0;
            if (n < 1 && sec && sec <= 50) {
              var left = sec;
              (function tick() {
                if (left <= 0) { poll(n + 1); return; }
                wait.textContent = "في زحمة على المساعد، هرد عليك كمان " + left + " ثانية...";
                left--; setTimeout(tick, 1000);
              })();
            } else fail();
          });
        })
        .catch(function () { clearTimeout(tm); fail(); });
    }
    groq();
  });
})();
