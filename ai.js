/* Village AI assistant: free, no account. Answers from kb.txt (site content) and general knowledge. Nothing is stored. */
(function () {
  if (/admin\.html$/.test(location.pathname)) return;
  var API = "https://text.pollinations.ai/openai";
  var GROQ = "https://bartabat-ai.mohamedhanymo082.workers.dev/";
  var kb = "", kbS = "", kbN = "", hist = [], busy = false, last = 0, kbState = "idle", pending = "", kbErrShown = false;
  var fab = document.createElement("button");
  fab.className = "ai-fab"; fab.type = "button"; fab.setAttribute("aria-label", "اسأل مساعد برطباط");
  fab.innerHTML = '<span aria-hidden="true">✨</span> اسأل برطباط';
  var box = document.createElement("div");
  box.className = "ai-box"; box.hidden = true;
  box.innerHTML = '<div class="ai-head"><b>مساعد برطباط الذكي</b><button type="button" class="ai-x" aria-label="إغلاق">×</button></div>' +
    '<div class="ai-msgs" id="ai-msgs" role="log" aria-live="polite"></div>' +
    '<p class="ai-note">ذكاء اصطناعي وممكن يغلط. لأي حاجة مهمة اتأكد، أو ابعت رسالة للإدارة من أسفل صفحة <a href="about.html">عن برطباط</a>.</p>' +
    '<form class="ai-form" id="ai-form"><input id="ai-in" type="text" maxlength="400" autocomplete="off" placeholder="اسأل عن البلد أو الصفحة أو أي حاجة" required><button class="btn gold" type="submit">إرسال</button></form>';
  document.body.appendChild(fab); document.body.appendChild(box);
  var msgs = box.querySelector("#ai-msgs"), form = box.querySelector("#ai-form"), inp = box.querySelector("#ai-in");
  function add(role, text) {
    var d = document.createElement("div"); d.className = "ai-m " + (role === "user" ? "me" : "bot"); d.textContent = text;
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
  }
  function nrm(s) { return (s || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي"); }
  function keys(q) {
    var stop = /^(ايه|فين|مين|كام|هل|اللي|عن|في|من|علي|على|هو|هي|ده|دي|دا|ازاي|ليه|امتي|يعني)$/;
    return nrm(q).replace(/[؟?!.,،:]/g, " ").split(/\s+/).map(function (w) { return w.replace(/^(وال|بال|لل|ال|و)(?=.{3})/, ""); }).filter(function (w) { return w.length > 2 && !stop.test(w); });
  }
  function score(line, ks) { var n = nrm(line), s = 0; ks.forEach(function (w) { if (n.indexOf(w) > -1) s++; }); return s; }
  // Stable facts: always keep section headers + site/rules sections; add the best-matching lines. News: newest 4 + best matches.
  function pick(q) {
    var ks = keys(q), out = [], sec = "", total = 0;
    var sl = kbS.split("\n"), scored = [];
    sl.forEach(function (ln, i) {
      if (/^== /.test(ln)) { sec = ln; return; }
      if (!ln.trim()) return;
      var always = /قواعد|عن الموقع|أرقام مهمة/.test(sec);
      scored.push({ i: i, ln: ln, sec: sec, sc: always ? 99 : score(ln, ks) });
    });
    scored.sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    var chosen = [], cap = 7000;
    scored.forEach(function (o) { if ((o.sc > 0) && total + o.ln.length < cap) { chosen.push(o); total += o.ln.length; } });
    chosen.sort(function (a, b) { return a.i - b.i; });
    var last2 = "";
    chosen.forEach(function (o) { if (o.sec !== last2) { out.push(o.sec); last2 = o.sec; } out.push(o.ln); });
    var nl = kbN.split("\n").filter(function (l) { return l.trim(); }), ns = [], nt = 0;
    nl.forEach(function (l, i) { ns.push({ i: i, l: l, sc: i < 4 ? 50 - i : score(l, ks) }); });
    ns.sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    var nc = [];
    ns.forEach(function (o) { if (o.sc > 0 && nc.length < 9 && nt + o.l.length < 4500) { nc.push(o); nt += o.l.length; } });
    nc.sort(function (a, b) { return a.i - b.i; });
    out.push("== منشورات الصفحة (الأحدث أولًا، مختارة حسب السؤال) =="); nc.forEach(function (o) { out.push(o.l); });
    return out.join("\n");
  }
  // Knowledge loading is a hard gate: no question is sent while the file is missing or still loading.
  function kbUsable(t) { return typeof t === "string" && t.replace(/\s+/g, "").length > 0; }
  function kbError() {
    if (kbErrShown) return; kbErrShown = true;
    var d = document.createElement("div"); d.className = "ai-m bot";
    d.textContent = "معلش، معلومات الموقع مش محمّلة، فمش هبعت سؤالك من غيرها. دوس الزرار اللي تحت وجرب تاني.";
    var b = document.createElement("button"); b.type = "button"; b.className = "btn gold ai-retry"; b.textContent = "جرب تحميل المعلومات تاني";
    b.addEventListener("click", function () { if (d.parentNode) d.parentNode.removeChild(d); loadKb(); });
    d.appendChild(b); msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
  }
  function loadKb() {
    kbState = "loading"; kbErrShown = false;
    var v = Date.now(), left = 2, ok = false;
    function finish() {
      left--; if (left > 0) return;
      if (ok && kbUsable(kbS)) { kbState = "ready"; if (pending) { var q = pending; pending = ""; ask(q); } }
      else { kbState = "error"; kbError(); }
    }
    function got(txt, isStable) { if (isStable) kbS = txt; else kbN = txt; kb = kbS + "\n" + kbN; if (isStable && kbUsable(txt)) ok = true; finish(); }
    fetch("kb-stable.txt?v=" + v).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) { got(t, true); }).catch(function () { finish(); });
    fetch("kb-news.txt?v=" + v).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) { got(t, false); }).catch(function () { finish(); });
  }
  var opened = false;
  fab.addEventListener("click", function () {
    box.hidden = !box.hidden;
    if (!box.hidden && !opened) {
      opened = true;
      add("bot", "أهلًا بيك في برطباط نيوز! اسألني عن البلد أو أخبار الصفحة أو أي معلومة عامة، وهرد عليك على طول.");
      loadKb();
    }
    if (!box.hidden) inp.focus();
  });
  box.querySelector(".ai-x").addEventListener("click", function () { box.hidden = true; });
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = inp.value.trim(); if (!q || busy) return;
    if (Date.now() - last < 2500) return;
    if (kbState !== "ready" || !kbUsable(kbS)) {
      pending = q; inp.value = "";
      if (kbState === "loading") { add("bot", "بجهز معلومات الموقع، استنى لحظة وأنا هرد على سؤالك."); }
      else { add("bot", "معلش، معلومات الموقع لسه مش محمّلة، فمش هبعت سؤالك من غيرها. جرّب التحميل تاني من الزرار تحت."); kbError(); }
      return;
    }
    ask(q);
  });
  function ask(q) {
    last = Date.now(); busy = true; inp.value = ""; add("user", q);
    var wait = add("bot", "بفكر...");
    var sys = "أنت مساعد موقع «برطباط نيوز»، موقع صفحة أخبار قرية برطباط (مركز مغاغة، محافظة المنيا، مصر). رد بالعربية المصرية البسيطة بأسلوب ودود ومختصر وواضح.\n" +
      "القاعدة الأولى: لو السؤال عن برطباط أو قرى برطباط أو مركز مغاغة أو محافظة المنيا أو الصفحة أو الموقع، اعتمد على ملف المعلومات اللي تحت. الملف مكتوب فيه مصدر كل معلومة وسنتها، فلو المعلومة قديمة (زي تعداد 2006) قول إنها قديمة وإن الأرقام الحالية ممكن تكون اتغيرت.\n" +
      "القاعدة التانية: ممنوع تألّف أسماء أو أرقام تليفونات أو أسعار أو مواعيد أو أحداث مش مكتوبة في الملف. لو حد سأل عن حاجة مش موجودة، قول بصراحة إنك مش متأكد وإن الأفضل يبعت رسالة للإدارة من صفحة تواصل أو يتأكد من الجهة الرسمية.\n" +
      "القاعدة التالتة: لأي سؤال عام بعيد عن البلد (علوم، تاريخ، رياضة، أسعار، أخبار...) جاوب من معرفتك، واستخدم البحث على الإنترنت لو السؤال عن حاجة حديثة أو متغيرة، ونبّه في الآخر بجملة قصيرة إنك ممكن تغلط في المعلومات الحديثة. لو نتايج البحث على الإنترنت اختلفت مع ملف الموقع في حاجة عن برطباط أو مغاغة أو المنيا، اعتمد على ملف الموقع وقول إن ده اللي عندنا في الموقع. في الأسئلة الطبية أو القانونية انصح بسؤال مختص.\n" +
      "القاعدة الرابعة: لو حد سأل عن عنوان الموقع أو إنه شغال، العنوان الرسمي الوحيد هو https://bartabatnews.github.io وبس. ممنوع تذكر أي دومين تاني، وممنوع تقول إن الموقع مش متاح بناءً على نتائج بحث إنترنت.\n" +
      "القاعدة الخامسة: اكتب الرد بنص عادي بس، من غير أي ماركداون خالص. ممنوع تمامًا علامة النجمة (* أو **) وعلامة الشباك (#) وأي رمز في أول السطر زي * أو - أو •، وممنوع تعمل قوايم منقطة. لو عندك أكتر من نقطة اكتب كل نقطة في سطر لوحدها من غير أي رمز في أولها، ولو محتاج تفصل استخدم سطر فاضي. الأرقام والأسماء تتكتب عادية من غير نجوم حوالينها، والروابط تتكتب كنص عادي من غير أقواس مربعة.\n" +
      "مثال صح: في الموقع ٣٩ مقبرة في الجبانة العلوية و٨٨٨ فتحة مقبرة في الجبانة السفلية.\n" +
      "مثال غلط: **الجبانة العلوية** فيها ٣٩ مقبرة، أو * ٣٩ مقبرة، أو ### المصادر.\n" +
      "القاعدة السادسة: اذكر المصدر بس لو مكتوب حرفيًا في ملف المعلومات اللي اتبعتلك. لو المصدر مش مكتوب في الملف، الرد ما يذكرش أي مصدر خالص: لا موقع ولا وزارة ولا هيئة ولا دليل ولا كتاب ولا سنة ولا تاريخ، وممنوع كمان تقول من أين المعلومة في الواقع أو إنها من معرفتك العامة. في الحالة دي اكتب المعلومة من غير أي سطر مصدر. ممنوع تخترع اسم مصدر أو سنة أو جهة عشان تدعم كلامك.\n" +
      "القاعدة السابعة: ممنوع يظهر أي رقم في الرد إلا لو الرقم نفسه مكتوب حرفيًا في ملف المعلومات اللي اتبعتلك. ده يشمل الأعداد والتواريخ والسنين والمسافات والمساحات وعدد السكان والنسب والأسعار والمواعيد. لو الرقم مش مكتوب في الملف، ما تقولوش خالص ولا تقرّبه ولا تقول تقريبًا، حتى لو متأكد إنه صح من معرفتك العامة. مثال: لو الملف فيه رقمين لمكان معين، ممنوع تزود رقم تالت من عندك ولا تقرّبه ولا تقول تقريبًا.\n" +
      "القاعدة التامنة: أي رقم تليفون يطلع في الرد لازم يطلع معاه في نفس الجملة مصدره وسنته ومستوى تأكيده زي ما هما مكتوبين في الملف، من غير أي زيادة من عندك. لو الملف بيقول إن الرقم مؤكد من أكتر من مصدر قول كده، ولو بيقول إنه من مصدر واحد قديم أو غير مؤكد لازم تقول ده صريح. وأي رقم قديم لازم يبقى جنبه في نفس الجملة تنبيه إنه يتأكد قبل ما يتحرك أو يتصل، لأن الأرقام بتتغير. مثال على الشكل الصح: تليفون الإدارة التعليمية بمغاغة 0863550599، مذكور في الفجر 2022 وفي دليل شوية، وأي رقم من 2022 اتأكد منه قبل ما تتحرك. لو الملف مش فيه مصدر للرقم فمتذكرش الرقم خالص.\n" +
      "ممنوع تساعد في أي حاجة مؤذية أو مسيئة، ولا تدّع إنك إنسان.\n\nمعلومات الموقع:\nKB-SITE:bartabatnews\n" + (kbS ? pick(q) : "");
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
      fetch(GROQ, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: msgsArr }) })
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
  }
})();
