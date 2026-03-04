│ Installation Instructions (comments in README or popup)                                               │
│                                                                                                                │
│ 1. Run python3 generate-icons.py to create icons                                                               │
│ 2. Open Chrome → chrome://extensions                                                                           │
│ 3. Enable Developer Mode (top-right toggle)                                                                    │
│ 4. Click Load unpacked → select the ResumeExtension/ folder                                                    │
│ 5. Click the extension icon → upload your resume PDF + enter your Anthropic API key → Save                     │
│ 6. Navigate to any LinkedIn job posting                                                                        │
│                                                                                                                │
│ ---                                                                                                            │
│ Verification                                                                                                   │
│                                                                                                                │
│ 1. Open chrome://extensions, load unpacked, verify no manifest errors                                          │
│ 2. Click popup → upload a PDF resume → paste API key → Save → status shows green checkmark                     │
│ 3. Navigate to https://www.linkedin.com/jobs/view/ (any job)                                                   │
│ 4. Banner appears in bottom-right with "Analyzing..." spinner                                                  │
│ 5. After 5–15 seconds, banner updates with colored score badge and reasoning                                   │
│ 6. Click ✕ → banner dismisses; navigate to different job → banner reappears fresh                              │
│ 7. Click "Recalculate" → spinner shows, score updates                                                          │
│ 8. Test error cases: navigate without resume configured → banner shows "Configure resume in popup"    
