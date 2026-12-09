import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, deleteDoc, getDoc, getDocs, query, orderBy, limit, onSnapshot, addDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const cfg = {
  apiKey: "AIzaSyCJKlMZhQ1s4V5TyvN74zwV91LeXQIDESc",
  authDomain: "bartabat-news.firebaseapp.com",
  projectId: "bartabat-news",
  appId: "1:204672825201:web:0859dd4dc83e207c57a8d0"
};
const OWNER = "mohamedhanymo082@gmail.com";
const app = initializeApp(cfg);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (id) => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };
const say = (id, t, bad) => { const el = $(id); el.textContent = t; el.className = "amsg" + (bad ? " bad" : ""); };

function errText(e) {
  const c = (e && e.code) || "";
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return "الإيميل أو كلمة السر غلط.";
  if (/too-many/.test(c)) return "محاولات كتير. استنى شوية وجرب تاني.";
  if (/network/.test(c)) return "مفيش اتصال بالإنترنت.";
  if (/permission/.test(c)) return "مش مسموح لك بالعملية دي.";
  if (/email-already-in-use/.test(c)) return "الإيميل ده مسجل قبل كده. اطلب منه يدخل بـ نسيت كلمة السر.";
  return "حصلت مشكلة: " + (c || e.message || e);
}

async function isAdmin(user) {
  if (!user || !user.email) return false;
  const em = user.email.toLowerCase();
  if (em === OWNER) return true;
  try { const s = await getDoc(doc(db, "admins", em)); return s.exists(); } catch (e) { return false; }
}

onAuthStateChanged(auth, async (user) => {
  show("a-login", false); show("a-denied", false); show("a-app", false);
  if (!user) { show("a-login", true); return; }
  if (!(await isAdmin(user))) { show("a-denied", true); return; }
  $("a-who").textContent = user.email;
  show("a-app", true);
  loadPosts(); loadAdmins(); loadVisits(); startMsgs();
});

$("f-login").addEventListener("submit", async (ev) => {
  ev.preventDefault(); say("l-msg", "جاري الدخول...");
  try { await signInWithEmailAndPassword(auth, $("l-email").value.trim(), $("l-pass").value); say("l-msg", ""); }
  catch (e) { say("l-msg", errText(e), true); }
});
$("b-forgot").addEventListener("click", async () => {
  const em = $("l-email").value.trim();
  if (!em) { say("l-msg", "اكتب الإيميل الأول ثم اضغط الزر.", true); return; }
  try { await sendPasswordResetEmail(auth, em); say("l-msg", "اتبعت لك إيميل فيه رابط لتحديد كلمة السر. شوف الوارد أو الرسائل المزعجة (Spam)."); }
  catch (e) { say("l-msg", errText(e), true); }
});
const out = () => signOut(auth);
$("b-out").addEventListener("click", out); $("b-out2").addEventListener("click", out);

// images: shrink in the browser, keep data small
let imgs = [];
function shrink(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = rej;
    r.onload = () => {
      const im = new Image();
      im.onerror = rej;
      im.onload = () => {
        const m = 1000, k = Math.min(1, m / Math.max(im.width, im.height));
        const c = document.createElement("canvas");
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        let q = 0.72, d = c.toDataURL("image/jpeg", q);
        while (d.length > 260000 && q > 0.35) { q -= 0.1; d = c.toDataURL("image/jpeg", q); }
        res(d);
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
$("p-img").addEventListener("change", async (ev) => {
  imgs = []; $("p-prev").innerHTML = "";
  const files = [...ev.target.files].slice(0, 3);
  for (const f of files) {
    try { const d = await shrink(f); imgs.push(d); const i = document.createElement("img"); i.src = d; $("p-prev").appendChild(i); } catch (e) {}
  }
});

$("f-post").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const text = $("p-text").value.trim();
  if (!text) return;
  const now = new Date();
  const data = {
    tag: $("p-tag").value, text,
    ts: now.toISOString(),
    date: now.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" }),
    images: imgs, video: $("p-video").value.trim(),
    by: auth.currentUser.email
  };
  $("p-go").disabled = true; say("p-msg", "جاري النشر...");
  try {
    await setDoc(doc(collection(db, "posts")), data);
    say("p-msg", "تم النشر. هيظهر في صفحة الأخبار والرئيسية خلال دقيقتين.");
    $("f-post").reset(); imgs = []; $("p-prev").innerHTML = "";
    sessionStorage.removeItem("bt_live"); loadPosts();
  } catch (e) { say("p-msg", errText(e), true); }
  $("p-go").disabled = false;
});

async function loadPosts() {
  const box = $("a-posts"); box.textContent = "...";
  try {
    const s = await getDocs(query(collection(db, "posts"), orderBy("ts", "desc"), limit(30)));
    box.textContent = "";
    if (s.empty) { box.textContent = "لسه مفيش أخبار منشورة من هنا."; return; }
    s.forEach((d) => {
      const p = d.data();
      const row = document.createElement("div"); row.className = "arow";
      const t = document.createElement("div"); t.className = "atxt";
      t.textContent = "[" + p.tag + "] " + (p.date || "") + " · " + String(p.text).slice(0, 90);
      const b = document.createElement("button"); b.className = "btn danger"; b.type = "button"; b.textContent = "حذف";
      b.addEventListener("click", async () => {
        if (!confirm("متأكد إنك عايز تحذف الخبر ده؟")) return;
        try { await deleteDoc(d.ref); sessionStorage.removeItem("bt_live"); loadPosts(); } catch (e) { alert(errText(e)); }
      });
      row.append(t, b); box.appendChild(row);
    });
  } catch (e) { box.textContent = errText(e); }
}

async function loadAdmins() {
  const ul = $("a-admins"); ul.textContent = "";
  const add = (em, owner) => {
    const li = document.createElement("li");
    const s = document.createElement("span"); s.dir = "ltr"; s.textContent = em + (owner ? "  (صاحب الموقع)" : "");
    li.appendChild(s);
    if (!owner) {
      const b = document.createElement("button"); b.className = "btn danger"; b.type = "button"; b.textContent = "إزالة";
      b.addEventListener("click", async () => {
        if (!confirm("إزالة " + em + " من المشرفين؟")) return;
        try { await deleteDoc(doc(db, "admins", em)); loadAdmins(); } catch (e) { alert(errText(e)); }
      });
      li.appendChild(b);
    }
    ul.appendChild(li);
  };
  add(OWNER, true);
  try { const s = await getDocs(collection(db, "admins")); s.forEach((d) => { if (d.id !== OWNER) add(d.id, false); }); } catch (e) {}
}

$("f-admin").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const em = $("n-email").value.trim().toLowerCase();
  if (!em || em === OWNER) return;
  say("n-msg", "جاري إضافة المشرف...");
  try {
    const sec = initializeApp(cfg, "sec" + Date.now());
    const sa = getAuth(sec);
    const tmp = Array.from(crypto.getRandomValues(new Uint8Array(18))).map((x) => x.toString(36)).join("") + "Aa1!";
    await createUserWithEmailAndPassword(sa, em, tmp);
    await sendPasswordResetEmail(sa, em);
    await signOut(sa);
    await setDoc(doc(db, "admins", em), { email: em, by: auth.currentUser.email, at: new Date().toISOString() });
    say("n-msg", "تمت الإضافة. اتبعت لـ " + em + " إيميل ليحدد كلمة السر.");
    $("f-admin").reset(); loadAdmins();
  } catch (e) { say("n-msg", errText(e), true); }
});

async function loadVisits() {
  const B = "https://firestore.googleapis.com/v1/projects/bartabat-news/databases/(default)/documents/stats/";
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const g = async (id) => { try { const r = await fetch(B + id); const d = r.ok ? await r.json() : null; return d && d.fields && d.fields.n ? parseInt(d.fields.n.integerValue, 10) : 0; } catch (e) { return 0; } };
  const [t, a] = await Promise.all([g("d-" + day), g("total")]);
  const ar = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
  $("a-visits").textContent = "زوار النهارده: " + ar(t) + " · الإجمالي: " + ar(a);
}

let mUnsub = null, tUnsub = null, curT = null;
function startMsgs() {
  if (mUnsub) return;
  mUnsub = onSnapshot(query(collection(db, "threads"), orderBy("ts", "desc"), limit(60)), (s) => {
    const list = $("m-list"); list.textContent = ""; let un = 0;
    s.forEach((d) => {
      const t = d.data(); if (t.unread) un++;
      const b = document.createElement("button"); b.type = "button"; b.className = "mrow" + (t.unread ? " unread" : "");
      const l = document.createElement("span"); l.textContent = (t.name || "زائر " + d.id.slice(0, 5)) + ": " + (t.last || "");
      const r = document.createElement("small"); r.textContent = new Date(t.ts).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "short" });
      b.append(l, r); b.addEventListener("click", () => openThread(d.id));
      const wrap = document.createElement("div"); wrap.style.cssText = "display:flex;gap:6px;align-items:stretch";
      b.style.flex = "1";
      const x = document.createElement("button"); x.type = "button"; x.className = "btn"; x.textContent = "حذف المحادثة"; x.setAttribute("data-del-thread", d.id);
      x.addEventListener("click", () => delThread(d.id));
      wrap.append(b, x); list.appendChild(wrap);
    });
    if (s.empty) list.textContent = "مفيش رسائل لسه.";
    $("m-badge").textContent = un ? "(" + un + " جديدة)" : "";
  }, () => { $("m-list").textContent = "مش قادر أحمّل الرسائل."; });
}
function openThread(id) {
  curT = id; $("m-list").hidden = true; $("m-view").hidden = false;
  if (tUnsub) tUnsub();
  tUnsub = onSnapshot(query(collection(db, "threads", id, "msgs"), orderBy("ts")), (s) => {
    const box = $("m-thread"); box.textContent = "";
    s.forEach((d) => { const m = d.data(); const b = document.createElement("div"); b.className = "bub " + (m.from === "a" ? "me" : "adm"); const tx = document.createElement("div"); tx.textContent = m.text; b.appendChild(tx);
      const dx = document.createElement("button"); dx.type = "button"; dx.textContent = "حذف الرسالة"; dx.setAttribute("data-del-msg", d.id); dx.style.cssText = "margin-top:6px;font-size:.75rem;background:none;border:1px solid currentColor;border-radius:6px;color:inherit;opacity:.8;cursor:pointer;padding:2px 8px";
      dx.addEventListener("click", () => delMsg(id, d.id)); b.appendChild(dx); box.appendChild(b); });
    box.scrollTop = box.scrollHeight;
  });
  updateDoc(doc(db, "threads", id), { unread: false }).catch(() => {});
}
$("m-back").addEventListener("click", () => { if (tUnsub) tUnsub(); tUnsub = null; curT = null; $("m-view").hidden = true; $("m-list").hidden = false; });
$("f-reply").addEventListener("submit", async (ev) => {
  ev.preventDefault(); const text = $("m-text").value.trim(); if (!text || !curT) return;
  const ts = Date.now();
  try {
    await addDoc(collection(db, "threads", curT, "msgs"), { from: "a", text, ts });
    await updateDoc(doc(db, "threads", curT), { last: "الإدارة: " + text.slice(0, 180), ts, unread: false });
    $("m-text").value = "";
  } catch (e) { alert(errText(e)); }
});

async function delMsg(tid, mid) {
  if (!confirm("متأكد إنك عايز تحذف الرسالة دي؟ مش هتقدر ترجعها.")) return;
  try { await deleteDoc(doc(db, "threads", tid, "msgs", mid)); } catch (e) { alert(errText(e)); }
}
async function delThread(tid) {
  if (!confirm("متأكد إنك عايز تحذف المحادثة كلها بكل رسايلها؟ مش هتقدر ترجعها.")) return;
  try {
    const ms = await getDocs(collection(db, "threads", tid, "msgs"));
    for (const d of ms.docs) await deleteDoc(d.ref);
    await deleteDoc(doc(db, "threads", tid));
    if (curT === tid) { if (tUnsub) tUnsub(); tUnsub = null; curT = null; $("m-view").hidden = true; $("m-list").hidden = false; }
  } catch (e) { alert(errText(e)); }
}
$("m-delall").addEventListener("click", () => { if (curT) delThread(curT); });
