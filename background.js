// Resume Fit — background service worker
// Calls Anthropic API directly via fetch (no Node SDK in extensions).

const SCORING_SYSTEM_PROMPT = `You are an expert recruiter and career coach. You will be given a candidate's resume and a job description.

Your task is to evaluate how well the candidate's qualifications match the job requirements.

Output a JSON object with exactly two fields:
- "score": a number between -1.0 and +1.0 where:
    -1.0 = severely underqualified (major skill gaps, missing required experience)
    -0.5 = somewhat underqualified (missing some key requirements)
     0.0 = strong match (qualifications align well with requirements)
    +0.5 = somewhat overqualified (significantly more experience than needed)
    +1.0 = severely overqualified (far exceeds all requirements)
- "reasoning": a single sentence (max 30 words) explaining the score.

Respond with ONLY the JSON object, no other text.`;

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== 'score') return false;

  handleScore(message).then(sendResponse).catch((err) => {
    sendResponse({ error: err.message || 'Unknown error' });
  });

  // Return true to keep the message channel open for async response
  return true;
});

async function handleScore({ jobText, jobTitle, company }) {
  const { resumeBase64, apiKey } = await new Promise((resolve) => {
    chrome.storage.local.get(['resumeBase64', 'apiKey'], resolve);
  });

  if (!resumeBase64) {
    return { error: 'No resume configured. Click the extension icon to upload your PDF.' };
  }
  if (!apiKey) {
    return { error: 'No API key configured. Click the extension icon to enter your Anthropic API key.' };
  }

  const trimmedJob = jobText.slice(0, 8000);
  const contextLine = [jobTitle, company].filter(Boolean).join(' at ');
  const userText = contextLine
    ? `POSITION: ${contextLine}\n\nJOB DESCRIPTION:\n---\n${trimmedJob}\n---\n\nEvaluate the candidate's fit.`
    : `JOB DESCRIPTION:\n---\n${trimmedJob}\n---\n\nEvaluate the candidate's fit.`;

  const body = {
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 256,
    system: SCORING_SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'document',
            source: {
              type: 'base64',
              media_type: 'application/pdf',
              data: resumeBase64,
            },
          },
          {
            type: 'text',
            text: userText,
          },
        ],
      },
    ],
  };

  const RETRYABLE = new Set([429, 529]);
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 2000 * attempt)); // 2s, 4s
    }
    response = await fetch(ANTHROPIC_API_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (response.ok || !RETRYABLE.has(response.status)) break;
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new Error(`Anthropic API error ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const rawText = data?.content?.[0]?.text ?? '';

  // Parse JSON from model response (strip markdown fences if present)
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Could not parse score from model response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    throw new Error('Invalid JSON in model response.');
  }

  const score = typeof parsed.score === 'number' ? parsed.score : parseFloat(parsed.score);
  if (isNaN(score)) {
    throw new Error('Score field is not a number.');
  }

  return {
    score: Math.max(-1, Math.min(1, score)),
    reasoning: parsed.reasoning || '',
  };
}
