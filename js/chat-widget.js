import { getChatAnswer } from "./chatbot.js";

const root = document.querySelector("[data-chat-widget-root]");

async function loadChatWidget() {
  const response = await fetch(new URL("../partials/chat-widget.html", import.meta.url));
  if (!response.ok) throw new Error(`Chat widget request failed with ${response.status}`);
  root.innerHTML = await response.text();

  const chatToggle = root.querySelector("#chat-toggle");
  const chatPanel = root.querySelector("#chat-panel");
  const chatClose = root.querySelector("#chat-close");
  const chatForm = root.querySelector("#chat-form");
  const chatInput = root.querySelector("#chat-input");
  const chatMessages = root.querySelector("#chat-messages");
  const quickQuestions = root.querySelectorAll("[data-chat-question]");

  function setChatOpen(isOpen) {
    chatPanel.hidden = !isOpen;
    chatToggle.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) chatInput.focus();
  }

  function addChatMessage(text, sender, link) {
    const message = document.createElement("p");
    message.className = `chat-message chat-message--${sender}`;
    message.textContent = text;
    chatMessages.append(message);

    if (link) {
      const messageLink = document.createElement("a");
      messageLink.className = "chat-message__link";
      messageLink.href = link.href;
      messageLink.textContent = link.label;
      if (link.external) {
        messageLink.target = "_blank";
        messageLink.rel = "noreferrer";
      }
      chatMessages.append(messageLink);
    }
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function replyToChat(question) {
    const answer = getChatAnswer(question);
    addChatMessage(question, "user");
    addChatMessage(answer.text, "assistant", answer.link);
  }

  chatToggle.addEventListener("click", () => setChatOpen(chatPanel.hidden));
  chatClose.addEventListener("click", () => setChatOpen(false));
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = chatInput.value.trim();
    if (!question) return;
    chatInput.value = "";
    replyToChat(question);
  });
  quickQuestions.forEach((button) => {
    button.addEventListener("click", () => replyToChat(button.dataset.chatQuestion));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !chatPanel.hidden) {
      setChatOpen(false);
      chatToggle.focus();
    }
  });
}

if (root) {
  loadChatWidget().catch((error) => {
    console.error("Unable to load the Epsilon chat widget.", error);
    root.textContent = "Chat support is temporarily unavailable. Please contact Epsilon Clubs.";
  });
}
