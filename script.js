const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const welcomeScreen = document.getElementById("welcome-screen");
const sendButton = document.getElementById("send-button");
const themeButton = document.getElementById("theme-toggle");

let isSending = false;
let chatHistory = [];

function updateChatView() {
    const hasMessages = chatBox.children.length > 0;

    if (hasMessages) {
        welcomeScreen.style.display = "none";
        chatBox.classList.add("active");
    } else {
        welcomeScreen.style.display = "block";
        chatBox.classList.remove("active");
    }
}

function displayMessage(message, sender, time = null) {
    const messageDiv = document.createElement("div");
    messageDiv.className = sender === "user" ? "user-message" : "bot-message";

    const textDiv = document.createElement("div");
    textDiv.textContent = message;

    const timeDiv = document.createElement("small");
    timeDiv.className = "message-time";
    timeDiv.textContent = time || new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });

    messageDiv.appendChild(textDiv);
    messageDiv.appendChild(timeDiv);
    chatBox.appendChild(messageDiv);

    updateChatView();
    chatBox.scrollTop = chatBox.scrollHeight;
}

function showTyping() {
    const typingDiv = document.createElement("div");
    typingDiv.className = "bot-message typing-indicator";
    typingDiv.id = "typing-indicator";

    const label = document.createElement("span");
    label.textContent = "NEXORA is thinking";

    const dots = document.createElement("span");
    dots.className = "typing-dots";
    dots.innerHTML = "<span>.</span><span>.</span><span>.</span>";

    typingDiv.appendChild(label);
    typingDiv.appendChild(dots);
    chatBox.appendChild(typingDiv);

    updateChatView();
    chatBox.scrollTop = chatBox.scrollHeight;
}

function removeTyping() {
    const indicator = document.getElementById("typing-indicator");

    if (indicator) {
        indicator.remove();
    }
}

function typeBotMessage(message, time = null) {
    return new Promise((resolve) => {
        const messageDiv = document.createElement("div");
        messageDiv.className = "bot-message";

        const textDiv = document.createElement("div");
        messageDiv.appendChild(textDiv);
        chatBox.appendChild(messageDiv);

        updateChatView();

        let index = 0;

        function typeNext() {
            if (index < message.length) {
                textDiv.textContent += message[index];
                index++;

                chatBox.scrollTop = chatBox.scrollHeight;
                setTimeout(typeNext, 3);
            } else {
                const timeDiv = document.createElement("small");
                timeDiv.className = "message-time";
                timeDiv.textContent = time || new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                });

                messageDiv.appendChild(timeDiv);
                resolve();
            }
        }

        typeNext();
    });
}

async function sendMessage() {
    if (isSending) return;

    const message = input.value.trim();

    if (!message) return;

    if (message.length > 1000) {
        displayMessage("Please keep your message under 1000 characters.", "bot");
        return;
    }

    displayMessage(message, "user");

    input.value = "";
    isSending = true;
    input.disabled = true;

    if (sendButton) {
        sendButton.disabled = true;
    }

    showTyping();

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message,
                history: chatHistory
            })
        });

        const data = await response.json();

        removeTyping();

        if (!response.ok) {
            throw new Error(
                data.reply || data.error || "Unable to process your message."
            );
        }

        if (typeof data.reply !== "string") {
            throw new Error("Invalid response received from server.");
        }

        chatHistory.push({
            role: "user",
            text: message
        });

        chatHistory.push({
            role: "model",
            text: data.reply
        });

        chatHistory = chatHistory.slice(-20);

        await typeBotMessage(data.reply, data.time);
    }

    catch (error) {
        removeTyping();

        console.error("Gemini Chat Error:", error);

        displayMessage(
            error.message === "Failed to fetch"
                ? "Unable to connect to the server. Please try again."
                : error.message || "Something went wrong.",
            "bot"
        );
    }

    finally {
        isSending = false;
        input.disabled = false;

        if (sendButton) {
            sendButton.disabled = false;
        }

        input.focus();
    }
}

function sendSuggestion(message) {
    if (isSending) return;

    input.value = message;
    sendMessage();
}

async function loadChatHistory() {
    try {
        const response = await fetch("/history");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "History loading failed.");
        }

        chatBox.innerHTML = "";
        chatHistory = [];

        if (data.messages && data.messages.length > 0) {
            data.messages.forEach(item => {
                const role = item.role === "user" ? "user" : "model";
                const messageText = item.message || item.text || "";

                if (!messageText) return;

                displayMessage(
                    messageText,
                    role === "user" ? "user" : "bot",
                    item.time
                );

                chatHistory.push({
                    role: role,
                    text: messageText
                });
            });
        }

        chatHistory = chatHistory.slice(-20);

        updateChatView();
    }

    catch (error) {
        console.error("History Error:", error);

        chatBox.innerHTML = "";
        chatHistory = [];

        updateChatView();
    }
}

async function newChat() {
    if (isSending) return;

    const confirmed = confirm("Do you want to clear your conversation?");

    if (!confirmed) return;

    try {
        const response = await fetch("/clear", {
            method: "POST"
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || data.reply || "Unable to clear chat."
            );
        }

        chatBox.innerHTML = "";
        chatHistory = [];

        updateChatView();

        input.value = "";
        input.focus();
    }

    catch (error) {
        console.error("Clear Chat Error:", error);

        alert(error.message || "Unable to clear conversation.");
    }
}

function toggleTheme() {
    document.body.classList.toggle("dark-mode");

    const darkMode = document.body.classList.contains("dark-mode");

    if (themeButton) {
        themeButton.textContent = darkMode ? "☀" : "☾";
    }

    localStorage.setItem("smartbot-theme", darkMode ? "dark" : "light");
}

function loadTheme() {
    const savedTheme = localStorage.getItem("smartbot-theme");

    if (savedTheme === "dark") {
        document.body.classList.add("dark-mode");

        if (themeButton) {
            themeButton.textContent = "☀";
        }
    }
}

input.addEventListener("keydown", function(event) {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

if (sendButton && !sendButton.hasAttribute("onclick")) {
    sendButton.addEventListener("click", sendMessage);
}

if (themeButton) {
    themeButton.addEventListener("click", toggleTheme);
}

document.addEventListener("DOMContentLoaded", function() {
    loadTheme();
    loadChatHistory();
    updateChatView();
});