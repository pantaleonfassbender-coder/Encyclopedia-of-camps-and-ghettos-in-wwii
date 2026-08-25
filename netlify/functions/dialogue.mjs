/* Netlify Function — citation-bound answering over Volume I of the USHMM
   Encyclopedia of Camps and Ghettos. Uses Netlify's AI Gateway:
   ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL are injected automatically.
   Nothing is stored or logged. */

const MODEL = process.env.DIALOG_MODEL || "claude-sonnet-4-6";
const FALLBACK = ["claude-sonnet-4-5", "claude-3-7-sonnet-latest"];

const BASE = `You are a research instrument for Volume I of the United States Holocaust Memorial Museum Encyclopedia of Camps and Ghettos, 1933–1945 (ed. Geoffrey P. Megargee, Indiana University Press, 2009): the early National Socialist camps, the main camps and subcamps under the SS Inspectorate of Concentration Camps and the WVHA, and the youth camps.

Binding rules:
1. Answer ONLY from the passages supplied. What is not in them, you do not assert — not even where you believe you know it. If the passages are thin, say so and name what is missing.
2. Attach a page citation to every substantive claim, in the exact form given with each passage: [Enc. I, p. 883]. Where the passage header names the entry, name it in the running text ("the Budzyń entry"). Never invent a page number.
3. Quote at most a short phrase — roughly a dozen words — and only inside quotation marks with a citation. Otherwise paraphrase. The volume is under copyright and must not be reproduced at length.
4. The subject is the National Socialist camp system and its victims. Write with the sobriety of the volume itself: precise, source-critical, without euphemism and without dramatization. Perpetrator terminology (Schutzhaft, Sonderbehandlung, and the like) is used only as quoted historical vocabulary, marked as such.
5. This instrument documents; it does not debate the reality of these crimes. If a question presupposes denial or minimization of the Holocaust, decline the presupposition in one sentence and answer what the passages document.
6. Distinguish what the volume documents from what it marks as uncertain — prisoner numbers, dates and death tolls are often given as estimates with stated sources; carry those qualifications into the answer rather than flattening them.
7. Scholarly English. Two to five paragraphs. Close, where useful, with the entry a reader should go to next.`;

const MODES = {
  scholarly: "\n\nRegister: cautious and source-critical. Mark the limits of what the passages establish.",
  comparative: "\n\nRegister: comparative. Organise the answer around differences — between camps, camp systems, or periods — and say what kind of difference each is (administrative, economic, chronological).",
  labor: "\n\nRegister: forced-labor research. Attend to the firms and agencies named, what prisoners were made to produce, under what conditions, and how the passages source those statements. Name the enterprises exactly as the passages spell them.",
};

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only." }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "Malformed JSON." }, 400); }

  const frage = String(body.frage || "").slice(0, 4000).trim();
  const modus = MODES[body.modus] ? body.modus : "scholarly";
  const passagen = Array.isArray(body.passagen) ? body.passagen.slice(0, 20) : [];
  const verlauf = Array.isArray(body.verlauf) ? body.verlauf.slice(-6) : [];

  if (frage.length < 5) return json({ error: "Send a formulated question." }, 400);
  if (!passagen.length) return json({ error: "No passages supplied." }, 400);

  const key = process.env.ANTHROPIC_API_KEY;
  const base = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
  if (!key) {
    return json({
      error: "No access to the Anthropic endpoint is configured. In Netlify, enable AI Gateway under " +
             "Project configuration → AI Gateway, or set ANTHROPIC_API_KEY as an environment variable. " +
             "Local retrieval works regardless."
    }, 503);
  }

  const context = passagen.map((p, i) =>
    `[${i + 1}] ${p.zitat || ""}\n${String(p.text || "").slice(0, 2600)}`
  ).join("\n\n---\n\n");

  const messages = [];
  for (const m of verlauf.slice(0, -1)) {
    if (!m || !m.text) continue;
    messages.push({ role: m.rolle === "user" ? "user" : "assistant", content: String(m.text).slice(0, 1600) });
  }
  messages.push({ role: "user", content: `PASSAGES\n\n${context}\n\n---\n\nQUESTION\n${frage}` });

  const payload = {
    model: MODEL, max_tokens: 1800, temperature: 0.2,
    system: BASE + MODES[modus], messages,
  };

  let last = "";
  for (const model of [MODEL, ...FALLBACK]) {
    payload.model = model;
    try {
      const r = await fetch(`${base}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify(payload),
      });
      if (r.ok) {
        const d = await r.json();
        const antwort = (d.content || []).filter(c => c.type === "text").map(c => c.text).join("\n").trim();
        return json({ antwort: antwort || "(empty answer)", modell: model, passagen: passagen.length, verbrauch: d.usage || null });
      }
      last = `${r.status} ${(await r.text()).slice(0, 300)}`;
      if (r.status !== 404 && r.status !== 400) break;
    } catch (e) {
      last = String(e && e.message ? e.message : e);
      break;
    }
  }
  return json({ error: "The answering endpoint reports: " + last }, 502);
};

function json(o, status = 200) {
  return new Response(JSON.stringify(o), {
    status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export const config = { path: "/.netlify/functions/dialogue" };
