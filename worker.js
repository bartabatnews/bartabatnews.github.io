// Bartabat News AI proxy — keeps the Groq API key server-side.
// Free Cloudflare Worker. POST {messages:[{role,content}]} -> Groq chat completion.
// Per-IP daily limit stored in KV (binding RATE). Secret: GROQ_KEY.

const ALLOWED_ORIGIN = "https://bartabatnews.github.io";
const MODEL = "openai/gpt-oss-120b";
const DAILY_LIMIT = 30;
const MAX_MSGS = 14;
const MAX_CONTENT = 4000;      // user / assistant messages
const MAX_SYSTEM = 20000;      // system message carries the site knowledge base
// Only the sites' own assistants send these markers, inside the knowledge message.
const KB_MARKERS = ["KB-SITE:bartabatnews", "KB-SITE:tarek-elgendy"];
const REFUSAL = "أنا مساعد الموقع، وبجاوب بس عن محتوى الموقع من ملف معلوماته. " +
  "الطلب ده وصل من غير ملف المعلومات، فمش هقدر أرد عليه. افتح المساعد من الموقع نفسه.";

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (request.method === "GET") {
      return new Response("bartabat-ai ok", { headers: corsHeaders() });
    }
    if (request.method !== "POST") {
      return jsonResp({ error: "method" }, 405);
    }
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return jsonResp({ error: "bad json" }, 400);
    }
    const msgs = Array.isArray(body.messages) ? body.messages.slice(-MAX_MSGS) : null;
    if (!msgs || !msgs.length ||
        msgs.some((m) => !m || typeof m.content !== "string" || !m.content.length ||
                         (m.role !== "system" && m.role !== "user" && m.role !== "assistant") ||
                         m.content.length > (m.role === "system" ? MAX_SYSTEM : MAX_CONTENT))) {
      return jsonResp({ error: "bad messages" }, 400);
    }

    // No site knowledge file -> refuse politely instead of answering from web search.
    const hasKb = msgs.some((m) => m.role === "system" &&
      KB_MARKERS.some((marker) => m.content.indexOf(marker) > -1));
    if (!hasKb) {
      return jsonResp({
        refused: true,
        reason: "knowledge-file-required",
        id: "bartabat-refusal",
        object: "chat.completion",
        model: MODEL,
        choices: [{ index: 0, message: { role: "assistant", content: REFUSAL }, finish_reason: "stop" }],
      }, 200);
    }

    // Per-IP daily limit (KV). Fail-open if KV errors so the site keeps working.
    try {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const key = "rl:" + day + ":" + ip;
      const used = parseInt((await env.RATE.get(key)) || "0", 10);
      if (used >= DAILY_LIMIT) {
        return jsonResp({ error: { message: "وصلت للحد اليومي. جرب بكرة." } }, 429);
      }
      ctx.waitUntil(env.RATE.put(key, String(used + 1), { expirationTtl: 90000 }));
    } catch (e) {}

    const groqResp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.GROQ_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: msgs,
        tools: [{ type: "browser_search" }],
        tool_choice: "auto",
        reasoning_effort: "low",
        max_tokens: 1200,
      }),
    });
    const text = await groqResp.text();
    return new Response(text, {
      status: groqResp.status,
      headers: Object.assign({ "Content-Type": "application/json" }, corsHeaders()),
    });
  },
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function jsonResp(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ "Content-Type": "application/json" }, corsHeaders()),
  });
}
