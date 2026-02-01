const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const submitBtn = form.querySelector('button[type="submit"]');

const DEFAULT_THINKING_TEXT = 'Thinking<<.';
const REQUEST_TIMEOUT_MS = 30000; // 30s

form.addEventListener('submit', handleSubmit);

async function handleSubmit(event) {
  event.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage) return;

  // Add user's message to the chat
  appendMessage('user', userMessage);

  // Clear and focus input
  input.value = '';
  input.focus();

  // Add temporary "thinking" message and keep a reference so we can replace it later
  const thinkingEl = appendMessage('bot', DEFAULT_THINKING_TEXT, { thinking: true });

  // Disable submit to avoid spamming the backend (good UX)
  submitBtn.disabled = true;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversation: [{ role: 'user', text: userMessage }] }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      // Server returned 4xx/5xx
      replaceThinkingWithError(thinkingEl, 'Failed to get response from server.');
      return;
    }

    // Parse JSON safely
    let data;
    try {
      data = await response.json();
    } catch (err) {
      replaceThinkingWithError(thinkingEl, 'Failed to parse server response.');
      return;
    }

    const result = data && (typeof data.result === 'string' ? data.result : (data.result != null ? String(data.result) : null));

    if (!result) {
      replaceThinkingWithError(thinkingEl, 'Sorry, no response received.');
      return;
    }

    // Replace the thinking message with the actual AI reply
    replaceThinkingWithText(thinkingEl, result);
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      replaceThinkingWithError(thinkingEl, 'Request timed out. Please try again.');
    } else {
      replaceThinkingWithError(thinkingEl, 'Failed to get response from server.');
    }
  } finally {
    submitBtn.disabled = false;
    input.focus();
  }
}

/**
 * Append a message to the chat box.
 * Returns the created element so the caller can later update/replace it.
 */
function appendMessage(role, text, options = {}) {
  const msgEl = document.createElement('div');
  msgEl.classList.add('message', role);
  if (options.thinking) msgEl.classList.add('thinking');

  // Avatar
  const avatarEl = document.createElement('div');
  avatarEl.classList.add('avatar');
  avatarEl.textContent = role === 'user' ? 'U' : 'G';

  // Bubble content
  const contentEl = document.createElement('div');
  contentEl.classList.add('bubble-content');
  // Use textContent to avoid XSS risks
  contentEl.textContent = text;

  if (role === 'user') {
    // user messages show content then avatar (right aligned)
    msgEl.appendChild(contentEl);
    msgEl.appendChild(avatarEl);
  } else {
    msgEl.appendChild(avatarEl);
    msgEl.appendChild(contentEl);
  }

  // Announce bot messages for assistive tech
  if (role === 'bot') msgEl.setAttribute('aria-live', 'polite');

  // Start with enter state for a subtle animation
  msgEl.classList.add('enter');
  chatBox.appendChild(msgEl);
  // Trigger transition to natural state on next frame
  requestAnimationFrame(() => msgEl.classList.remove('enter'));

  chatBox.scrollTop = chatBox.scrollHeight;
  return msgEl;
}

function replaceThinkingWithText(el, text) {
  const clean = (typeof text === 'string') ? text.trim() : (text != null ? String(text).trim() : '');
  if (!el) return appendMessage('bot', clean);
  const content = el.querySelector('.bubble-content');
  if (content) content.textContent = clean;
  else el.textContent = clean;
  el.classList.remove('thinking');
  el.classList.add('bot');
  // Announce model responses politely for assistive tech
  el.setAttribute('aria-live', 'polite');
  chatBox.scrollTop = chatBox.scrollHeight;
}

function replaceThinkingWithError(el, errorText) {
  const clean = (typeof errorText === 'string') ? errorText.trim() : (errorText != null ? String(errorText).trim() : '');
  if (!el) return appendMessage('bot', clean, { });
  const content = el.querySelector('.bubble-content');
  if (content) content.textContent = clean;
  else el.textContent = clean;
  el.classList.remove('thinking');
  el.classList.add('bot', 'error');
  // Keep an attribute to indicate an error state (useful for styling)
  el.setAttribute('aria-live', 'polite');
  chatBox.scrollTop = chatBox.scrollHeight;
}

// Optional: expose small API for tests or other scripts
window.chatUI = {
  appendMessage,
  replaceThinkingWithText,
  replaceThinkingWithError,
};
