const chat = document.getElementById("chat");
const form = document.getElementById("chat-form");
const input = document.getElementById("input");
const sendButton = document.getElementById("send");
const welcomeCard = document.getElementById("welcome-card");
const newChatBtn = document.getElementById("new-chat-btn");
const themeToggle = document.getElementById("theme-toggle");
const promptChips = document.querySelectorAll(".prompt-chip");

// One session ID per conversation; refreshing or starting a new chat creates a fresh one.
let sessionId = createSessionId();
let isSending = false;

function createSessionId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return "session-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}

// Theme initialization
function initTheme() {
  const saved = localStorage.getItem("neuroguide-theme");
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("neuroguide-theme", next);
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function scrollToBottom() {
  chat.scrollTop = chat.scrollHeight;
}

function autoResizeInput() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 140) + "px";
}

function createBotAvatarIcon() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const c1 = document.createElementNS(svgNS, "circle");
  c1.setAttribute("cx", "6");
  c1.setAttribute("cy", "7");
  c1.setAttribute("r", "2.2");

  const c2 = document.createElementNS(svgNS, "circle");
  c2.setAttribute("cx", "6");
  c2.setAttribute("cy", "17");
  c2.setAttribute("r", "2.2");

  const c3 = document.createElementNS(svgNS, "circle");
  c3.setAttribute("cx", "18");
  c3.setAttribute("cy", "12");
  c3.setAttribute("r", "2.4");

  const p1 = document.createElementNS(svgNS, "path");
  p1.setAttribute("d", "M8.1 7.8L15.7 11.1");

  const p2 = document.createElementNS(svgNS, "path");
  p2.setAttribute("d", "M8.1 16.2L15.7 12.9");

  svg.append(c1, c2, c3, p1, p2);
  return svg;
}

// Safely render plain text with lightweight **bold**, `code`, and bullet list formatting
function appendFormattedInline(parent, text) {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.appendChild(strong);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderBotText(bubble, text) {
  bubble.replaceChildren();
  const lines = text.split(/\r?\n/);
  let currentList = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      currentList = null;
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (!currentList) {
        currentList = document.createElement("ul");
        bubble.appendChild(currentList);
      }
      const li = document.createElement("li");
      appendFormattedInline(li, bulletMatch[1]);
      currentList.appendChild(li);
    } else {
      currentList = null;
      const p = document.createElement("p");
      appendFormattedInline(p, trimmed);
      bubble.appendChild(p);
    }
  }

  if (!bubble.hasChildNodes()) {
    bubble.textContent = text;
  }
}

function createLoadingIndicator() {
  const wrapper = document.createElement("div");
  wrapper.className = "typing-indicator";

  const dots = document.createElement("div");
  dots.className = "typing-dots";
  dots.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 3; i += 1) {
    dots.appendChild(document.createElement("span"));
  }

  const label = document.createElement("span");
  label.className = "typing-label";
  label.textContent = "Thinking...";

  wrapper.append(dots, label);
  return wrapper;
}

function addMessage(text, who, options = {}) {
  if (welcomeCard && !welcomeCard.classList.contains("hidden")) {
    welcomeCard.classList.add("hidden");
  }

  const row = document.createElement("div");
  row.className = "msg-row " + who + (options.isError ? " is-error" : "");

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  if (who === "bot") {
    avatar.appendChild(createBotAvatarIcon());
  } else {
    avatar.textContent = "You";
  }

  const content = document.createElement("div");
  content.className = "msg-content";

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";

  if (options.isLoading) {
    bubble.appendChild(createLoadingIndicator());
  } else if (who === "bot") {
    renderBotText(bubble, text);
  } else {
    bubble.textContent = text;
  }

  const meta = document.createElement("div");
  meta.className = "msg-meta";
  const timeEl = document.createElement("span");
  timeEl.textContent = formatTime(new Date());
  meta.appendChild(timeEl);

  let copyBtn = null;
  if (who === "bot") {
    copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy";
    if (options.isLoading) {
      copyBtn.hidden = true;
    }
    copyBtn.addEventListener("click", async () => {
      const answerText = bubble.dataset.rawText || bubble.textContent;
      try {
        await navigator.clipboard.writeText(answerText);
        copyBtn.textContent = "Copied";
        copyBtn.classList.add("copied");
        setTimeout(() => {
          copyBtn.textContent = "Copy";
          copyBtn.classList.remove("copied");
        }, 1600);
      } catch {
        copyBtn.textContent = "Unavailable";
      }
    });
    meta.appendChild(copyBtn);
  }

  if (text && who === "bot" && !options.isLoading) {
    bubble.dataset.rawText = text;
  }

  content.append(bubble, meta);
  row.append(avatar, content);
  chat.appendChild(row);
  scrollToBottom();

  return { row, bubble, timeEl, copyBtn };
}

async function sendMessage(presetText) {
  if (isSending) return;

  const message = (typeof presetText === "string" ? presetText : input.value).trim();
  if (!message) return;

  isSending = true;
  sendButton.disabled = true;

  addMessage(message, "user");
  if (typeof presetText !== "string") {
    input.value = "";
    autoResizeInput();
  }

  const pending = addMessage("", "bot", { isLoading: true });

  try {
    const response = await fetch("/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: message, session_id: sessionId })
    });

    if (!response.ok) {
      throw new Error("Server error " + response.status);
    }

    const data = await response.json();
    const answer = data.answer || "";
    pending.bubble.dataset.rawText = answer;
    renderBotText(pending.bubble, answer);
    pending.timeEl.textContent = formatTime(new Date());
    if (pending.copyBtn) {
      pending.copyBtn.hidden = false;
    }
  } catch (error) {
    pending.row.classList.add("is-error");
    pending.bubble.textContent = "Error: " + error.message;
    pending.timeEl.textContent = formatTime(new Date());
  } finally {
    isSending = false;
    sendButton.disabled = false;
    scrollToBottom();
    input.focus();
  }
}

function startNewChat() {
  if (isSending) return;
  sessionId = createSessionId();
  const rows = chat.querySelectorAll(".msg-row");
  rows.forEach((row) => row.remove());
  if (welcomeCard) {
    welcomeCard.classList.remove("hidden");
  }
  input.value = "";
  autoResizeInput();
  input.focus();
}

// Event listeners
initTheme();

form.addEventListener("submit", (e) => {
  e.preventDefault();
  sendMessage();
});

input.addEventListener("input", autoResizeInput);

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

newChatBtn.addEventListener("click", startNewChat);
themeToggle.addEventListener("click", toggleTheme);

promptChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const prompt = chip.getAttribute("data-prompt");
    if (prompt) {
      sendMessage(prompt);
    }
  });
});

input.focus();
