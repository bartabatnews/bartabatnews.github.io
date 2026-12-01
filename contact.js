import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, addDoc, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const app = initializeApp({ apiKey: "AIzaSyCJKlMZhQ1s4V5TyvN74zwV91LeXQIDESc", authDomain: "bartabat-news.firebaseapp.com", projectId: "bartabat-news", appId: "1:204672825201:web:0859dd4dc83e207c57a8d0" });
const auth = getAuth(app), db = getFirestore(app);
const $ = (id) => document.getElementById(id);
if ($("c-form")) {
  let uid = null, unsub = null, lastSend = 0;
  const say = (t, bad) => { const el = $("c-msg"); el.textContent = t; el.className = "amsg" + (bad ? " bad" : ""); };
  function watch() {
    if (unsub || !uid) return;
    unsub = onSnapshot(query(collection(db, "threads", uid, "msgs"), orderBy("ts")), (s) => {
      const box = $("c-thread"); box.textContent = "";
      s.forEach((d) => { const m = d.data(); const b = document.createElement("div"); b.className = "bub " + (m.from === "a" ? "adm" : "me"); b.textContent = m.text; box.appendChild(b); });
      $("c-thread-wrap").hidden = s.empty; box.scrollTop = box.scrollHeight;
    }, () => {});
  }
  onAuthStateChanged(auth, (u) => { if (u) { uid = u.uid; watch(); } });
  $("c-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const text = $("c-text").value.trim(), name = $("c-name").value.trim().slice(0, 60);
    if (!text) return;
    if (Date.now() - lastSend < 5000) { say("استنى ثواني قبل الرسالة اللي بعدها.", true); return; }
    lastSend = Date.now(); say("جاري الإرسال...");
    try {
      if (!uid) { const c = await signInAnonymously(auth); uid = c.user.uid; }
      const ts = Date.now();
      await setDoc(doc(db, "threads", uid), { name: name || ($("c-name").value.trim() ? "" : ""), last: text.slice(0, 200), ts, unread: true }, { merge: true });
      await addDoc(collection(db, "threads", uid, "msgs"), { from: "v", text, ts });
      $("c-text").value = ""; say("وصلت رسالتك للإدارة. الرد هيظهر هنا في نفس الصفحة، ارجع لها بنفس الجهاز والمتصفح.");
      watch();
    } catch (e) { say("معلش، الرسالة ما اتبعتتش. جرب تاني بعد شوية.", true); }
  });
}
