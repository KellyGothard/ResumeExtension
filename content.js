// Resume Fit — content script (injected into LinkedIn and Indeed job pages)

const BANNER_ID = 'resume-fit-banner';

function isJobView(url) {
  try {
    const u = new URL(url);
    const host = u.hostname;
    // LinkedIn: linkedin.com/jobs/view/12345/
    if (host.includes('linkedin.com')) return /\/jobs\/view\//.test(u.pathname);
    // Indeed: /viewjob?jk=... (direct page) or /jobs?...vjk=... (search panel)
    if (host.includes('indeed.com')) {
      return u.pathname === '/viewjob' || u.searchParams.has('vjk');
    }
  } catch (_) {}
  return false;
}

// ── Score badge helpers ──────────────────────────────────────────────────────

function getBadgeStyle(score) {
  if (score <= -0.6) return { bg: '#ef4444', label: 'Under' };
  if (score <= -0.2) return { bg: '#f97316', label: 'Under' };
  if (score <= +0.2) return { bg: '#22c55e', label: 'Match' };
  if (score <= +0.6) return { bg: '#3b82f6', label: 'Over'  };
  return                   { bg: '#a855f7', label: 'Over'  };
}

function formatScore(score) {
  const sign = score >= 0 ? '+' : '';
  return sign + score.toFixed(2);
}

// ── Banner ───────────────────────────────────────────────────────────────────

function createBanner() {
  const el = document.createElement('div');
  el.id = BANNER_ID;
  el.style.cssText = `
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 99999;
    width: 320px;
    background: #18181b;
    border: 1px solid #3f3f46;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.5);
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 13px;
    color: #f4f4f5;
    overflow: hidden;
  `;

  el.innerHTML = `
    <div style="
      display:flex;
      align-items:center;
      padding:10px 14px;
      border-bottom:1px solid #27272a;
      background:#1c1c1f;
    ">
      <span style="
        display:inline-block;
        width:12px;height:12px;
        background:#6366f1;
        border-radius:3px;
        margin-right:8px;
        flex-shrink:0;
      "></span>
      <strong style="font-size:13px;letter-spacing:-0.01em;">Resume Fit</strong>
      <button id="rf-close" style="
        margin-left:auto;
        background:none;border:none;
        color:#71717a;font-size:16px;
        cursor:pointer;line-height:1;
        padding:0 2px;
      ">✕</button>
    </div>
    <div id="rf-body" style="padding:12px 14px;">
      <div id="rf-analyzing" style="display:flex;align-items:center;gap:8px;color:#a1a1aa;">
        <span id="rf-spinner" style="font-size:16px;">⏳</span>
        <span>Analyzing…</span>
      </div>
      <div id="rf-result" style="display:none;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
          <span id="rf-badge" style="
            display:inline-flex;align-items:center;
            padding:3px 10px;border-radius:999px;
            font-size:12px;font-weight:600;color:#fff;
          "></span>
          <span id="rf-score" style="font-size:18px;font-weight:700;"></span>
        </div>
        <p id="rf-reasoning" style="
          color:#a1a1aa;font-size:12px;line-height:1.5;
          margin:0 0 10px;
        "></p>
        <div style="display:flex;justify-content:flex-end;">
          <button id="rf-recalc" style="
            background:#27272a;border:1px solid #3f3f46;
            color:#d4d4d8;border-radius:6px;
            font-size:12px;padding:4px 10px;cursor:pointer;
          ">↻ Recalculate</button>
        </div>
      </div>
      <div id="rf-error" style="display:none;color:#ef4444;font-size:12px;line-height:1.5;">
        <span id="rf-error-msg"></span>
        <br/>
        <button id="rf-retry" style="
          margin-top:8px;background:#27272a;border:1px solid #3f3f46;
          color:#d4d4d8;border-radius:6px;
          font-size:12px;padding:4px 10px;cursor:pointer;
        ">Retry</button>
      </div>
    </div>
  `;

  return el;
}

function getBanner() {
  return document.getElementById(BANNER_ID);
}

function removeBanner() {
  const b = getBanner();
  if (b) b.remove();
}

function showAnalyzing() {
  const banner = getBanner();
  if (!banner) return;
  banner.querySelector('#rf-analyzing').style.display = 'flex';
  banner.querySelector('#rf-result').style.display    = 'none';
  banner.querySelector('#rf-error').style.display     = 'none';
  banner.querySelector('#rf-spinner').textContent     = '⏳';
}

function showResult(score, reasoning) {
  const banner = getBanner();
  if (!banner) return;

  const { bg, label } = getBadgeStyle(score);
  const badge = banner.querySelector('#rf-badge');
  badge.textContent   = label;
  badge.style.background = bg;

  banner.querySelector('#rf-score').textContent     = formatScore(score);
  banner.querySelector('#rf-reasoning').textContent = reasoning;

  banner.querySelector('#rf-analyzing').style.display = 'none';
  banner.querySelector('#rf-result').style.display    = 'block';
  banner.querySelector('#rf-error').style.display     = 'none';
}

function showError(msg) {
  const banner = getBanner();
  if (!banner) return;
  banner.querySelector('#rf-error-msg').textContent  = msg;
  banner.querySelector('#rf-analyzing').style.display = 'none';
  banner.querySelector('#rf-result').style.display    = 'none';
  banner.querySelector('#rf-error').style.display     = 'block';
}

// ── Job text extraction ───────────────────────────────────────────────────────

const DESC_SELECTORS = [
  // ── Indeed ──
  '#jobDescriptionText',                        // most reliable Indeed ID
  '[data-testid="jobDescriptionText"]',
  '.jobsearch-JobComponent-description',
  '.jobsearch-jobDescriptionText',
  '[class*="jobDescription"]',
  // ── LinkedIn ──
  '#job-details',
  '.jobs-description__content',
  '.jobs-description-content__text',
  '.jobs-description-content__text--stretch',
  '.jobs-description__container',
  '.jobs-box__html-content',
  '.jobs-description',
  '.description__text',
  '.description__text--rich',
  '.job-details-jobs-unified-top-card__content-container',
  '.jobs-details__main-content',
  '.job-view-layout',
  '[class*="jobs-description"]',
  '[class*="description-content"]',
  '[class*="job-description"]',
  // ── Semantic fallbacks ──
  'article',
  'main',
];

const TITLE_SELECTORS = [
  // Indeed
  '[data-testid="jobsearch-JobInfoHeader-title"]',
  'h1.jobsearch-JobInfoHeader-title',
  '[class*="jobInfoHeader-title"]',
  // LinkedIn
  '.job-details-jobs-unified-top-card__job-title',
  '[class*="top-card__job-title"]',
  '[class*="job-title"]',
  // Generic
  'h1',
];
const COMPANY_SELECTORS = [
  // Indeed
  '[data-testid="inlineHeader-companyName"]',
  '.jobsearch-InlineCompanyRating-companyHeader',
  '[class*="companyName"]',
  // LinkedIn
  '.job-details-jobs-unified-top-card__company-name',
  '.jobs-unified-top-card__company-name',
  '[class*="topcard__org-name"]',
];

function queryFirst(selectors) {
  for (const sel of selectors) {
    try {
      const el = document.querySelector(sel);
      if (el) return el;
    } catch (_) { /* ignore invalid selectors */ }
  }
  return null;
}

// Last-resort: find the visible element with the most text (>= minChars)
function findLargestTextBlock(minChars = 200) {
  const candidates = document.querySelectorAll('div, section, article');
  let best = null;
  let bestLen = minChars - 1;

  for (const el of candidates) {
    // Skip the banner itself and very shallow containers
    if (el.id === BANNER_ID) continue;
    // Only consider direct substantial blocks, not wrappers of the whole page
    const ownText = (el.innerText || '').trim();
    // Must have more text than children's average (i.e., not just a wrapper)
    const childCount = el.children.length;
    if (ownText.length > bestLen && childCount < 30) {
      bestLen = ownText.length;
      best = el;
    }
  }
  return best;
}

function extractJobData() {
  let descEl = queryFirst(DESC_SELECTORS);
  let jobText = descEl ? (descEl.innerText || '').trim() : '';

  // Fallback: scan DOM for largest text block
  if (jobText.length < 200) {
    const fallback = findLargestTextBlock(200);
    if (fallback && fallback.innerText.trim().length > jobText.length) {
      descEl  = fallback;
      jobText = fallback.innerText.trim();
      console.log('[ResumeFit] Used DOM-scan fallback, selector:', descEl.tagName, descEl.className.slice(0, 80));
    }
  } else {
    console.log('[ResumeFit] Found description via selector, length:', jobText.length);
  }

  const titleEl   = queryFirst(TITLE_SELECTORS);
  const companyEl = queryFirst(COMPANY_SELECTORS);

  const jobTitle = titleEl   ? titleEl.innerText.trim()   : '';
  const company  = companyEl ? companyEl.innerText.trim() : '';

  console.log('[ResumeFit] jobTitle:', jobTitle, '| company:', company, '| descLen:', jobText.length);

  return { jobText, jobTitle, company };
}

async function waitForJobText(maxAttempts = 20, interval = 600) {
  for (let i = 0; i < maxAttempts; i++) {
    const { jobText, jobTitle, company } = extractJobData();
    if (jobText.length >= 200) return { jobText, jobTitle, company };
    await new Promise((r) => setTimeout(r, interval));
  }
  // Final attempt: grab all visible body text as absolute last resort
  const bodyText = (document.body.innerText || '').trim();
  if (bodyText.length >= 200) {
    console.warn('[ResumeFit] Falling back to full body text, length:', bodyText.length);
    const titleEl   = queryFirst(TITLE_SELECTORS);
    const companyEl = queryFirst(COMPANY_SELECTORS);
    return {
      jobText:  bodyText.slice(0, 8000),
      jobTitle: titleEl   ? titleEl.innerText.trim()   : '',
      company:  companyEl ? companyEl.innerText.trim() : '',
    };
  }
  throw new Error('Could not extract job description. Open DevTools → Console and look for [ResumeFit] logs to debug.');
}

// ── Scoring pipeline ──────────────────────────────────────────────────────────

async function runScore() {
  showAnalyzing();

  let jobData;
  try {
    jobData = await waitForJobText();
  } catch (err) {
    showError(err.message);
    return;
  }

  chrome.runtime.sendMessage(
    { action: 'score', ...jobData },
    (response) => {
      if (chrome.runtime.lastError) {
        showError('Extension error: ' + chrome.runtime.lastError.message);
        return;
      }
      if (response.error) {
        showError(response.error);
        return;
      }
      showResult(response.score, response.reasoning);
    }
  );
}

// ── Banner lifecycle ──────────────────────────────────────────────────────────

let dismissed = false;

function injectBanner() {
  if (getBanner()) return; // already present
  const banner = createBanner();
  document.body.appendChild(banner);

  // Close button
  banner.querySelector('#rf-close').addEventListener('click', () => {
    dismissed = true;
    removeBanner();
  });

  // Recalculate button
  banner.querySelector('#rf-recalc').addEventListener('click', runScore);

  // Retry button
  banner.querySelector('#rf-retry').addEventListener('click', runScore);
}

function startAnalysis() {
  dismissed = false;
  injectBanner();
  runScore();
}

// ── URL polling (SPA navigation on LinkedIn and Indeed search pages) ──────────

let lastUrl = location.href;

setInterval(() => {
  const currentUrl = location.href;
  if (currentUrl === lastUrl) return;

  lastUrl = currentUrl;

  if (isJobView(currentUrl)) {
    dismissed = false;
    startAnalysis();
  } else {
    removeBanner();
  }
}, 800);

// Initial check on script load
if (isJobView(location.href)) {
  startAnalysis();
}
