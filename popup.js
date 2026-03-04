// State held in memory until Save is clicked
let pendingBase64 = null;
let pendingName   = null;

const fileInput   = document.getElementById('fileInput');
const fileName    = document.getElementById('fileName');
const fileSize    = document.getElementById('fileSize');
const apiKeyInput = document.getElementById('apiKeyInput');
const saveBtn     = document.getElementById('saveBtn');
const clearBtn    = document.getElementById('clearBtn');
const saveFeedback = document.getElementById('saveFeedback');
const statusDot   = document.getElementById('statusDot');
const statusLabel = document.getElementById('statusLabel');

function formatBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}

function updateStatus(hasResume, hasKey) {
  const ok = hasResume && hasKey;
  statusDot.className = 'status-dot ' + (ok ? 'ok' : 'warn');
  if (ok) {
    statusLabel.textContent = 'Ready';
  } else if (!hasResume && !hasKey) {
    statusLabel.textContent = 'Not configured';
  } else if (!hasResume) {
    statusLabel.textContent = 'Missing resume';
  } else {
    statusLabel.textContent = 'Missing API key';
  }
}

// Load saved state on popup open
chrome.storage.local.get(['resumeBase64', 'resumeName', 'apiKey'], (items) => {
  const hasResume = !!items.resumeBase64;
  const hasKey    = !!items.apiKey;

  if (hasResume) {
    fileName.textContent = items.resumeName || 'resume.pdf';
    fileSize.textContent = 'Saved';
  }
  if (hasKey) {
    // Show masked version
    apiKeyInput.value = items.apiKey;
  }
  updateStatus(hasResume, hasKey);
});

// File selection
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;

  fileName.textContent = file.name;
  fileSize.textContent = formatBytes(file.size) + ' — unsaved';

  const reader = new FileReader();
  reader.onload = (e) => {
    const bytes = new Uint8Array(e.target.result);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    pendingBase64 = btoa(binary);
    pendingName   = file.name;
  };
  reader.readAsArrayBuffer(file);
});

// Save
saveBtn.addEventListener('click', () => {
  const apiKey = apiKeyInput.value.trim();

  const toStore = { apiKey };
  if (pendingBase64) {
    toStore.resumeBase64 = pendingBase64;
    toStore.resumeName   = pendingName;
  }

  chrome.storage.local.set(toStore, () => {
    // Determine final state
    chrome.storage.local.get(['resumeBase64', 'apiKey'], (items) => {
      const hasResume = !!items.resumeBase64;
      const hasKey    = !!items.apiKey;
      updateStatus(hasResume, hasKey);

      if (pendingBase64) {
        fileSize.textContent = 'Saved';
        pendingBase64 = null;
        pendingName   = null;
      }
    });

    saveFeedback.classList.add('visible');
    setTimeout(() => saveFeedback.classList.remove('visible'), 2000);
  });
});

// Clear
clearBtn.addEventListener('click', () => {
  chrome.storage.local.clear(() => {
    pendingBase64 = null;
    pendingName   = null;
    fileName.textContent = 'Click to upload PDF';
    fileSize.textContent = 'No file selected';
    apiKeyInput.value = '';
    fileInput.value = '';
    updateStatus(false, false);
  });
});
