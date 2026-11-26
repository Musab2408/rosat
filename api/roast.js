// Vercel serverless function using Google's Gemini API (free tier).
// Your key lives in the GEMINI_API_KEY environment variable on Vercel,
// never in the page. Optionally set GEMINI_MODEL to change the model.

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Use POST' });
  }

  const { text, kind, level } = req.body || {};
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'No text provided' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'Server is missing GEMINI_API_KEY' });
  }

  const tone = {
    gentle: 'kind and encouraging, but still point out real problems',
    honest: 'direct and honest, with light humour',
    brutal: 'savage and funny like a roast, but every joke must point at a real, fixable problem'
  }[level] || 'direct and honest';

  const what = kind === 'resume' ? 'resume' : 'code';

  const prompt = `You are reviewing a ${what}. Tone: ${tone}.

Rules:
- Quote the EXACT line or phrase you are criticising (max 120 chars).
- Give a concrete fix for every issue.
- Give 3 to 5 issues, most important first.
- Score from 1 to 10 (integer).

Reply with ONLY valid JSON in this shape:
{"score": 7, "roast": "2-3 sentence overall roast", "issues": [{"quote": "...", "problem": "...", "fix": "..."}]}

Here is the ${what}:
"""
${text.slice(0, 4000)}
"""`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });

    const data = await r.json();
    if (!r.ok) {
      return res.status(502).json({ error: (data.error && data.error.message) || 'AI request failed' });
    }

    const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    let raw = (parts && parts[0] && parts[0].text) || '';
    raw = raw.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return res.status(502).json({ error: 'AI returned something unreadable, try again' });
    }

    return res.status(200).json(parsed);
  } catch (e) {
    return res.status(500).json({ error: 'Server error: ' + e.message });
  }
};
