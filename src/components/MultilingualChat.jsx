import React, { useState, useEffect, useRef } from "react";
import {
    MessageSquare,
    X,
    Send,
    Bot,
    Trash2,
    Sparkles,
    ChevronDown,
    Globe,
} from "lucide-react";

import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { getAllReports } from "../utils/reportStorage";
import {
    SUPPORTED_LANGUAGES,
    CHAT_LABELS,
    generateAssistantResponse,
} from "../utils/chatAssistant";

import "./MultilingualChat.css";

const LANG_STORAGE_KEY = "cleantrack_language";

export function MultilingualChat() {
    const { i18n } = useTranslation();
    const { currentUser } = useAuth();
    const [isOpen, setIsOpen] = useState(false);

    // Selected Language State (Defaults to i18n language or English)
    const [lang, setLang] = useState(() => {
        return i18n.language || "en";
    });

    // Synchronize when global i18n language changes
    useEffect(() => {
        if (i18n.language && i18n.language !== lang) {
            setLang(i18n.language);
        }
    }, [i18n.language]);

    // Chat History Key specific to logged-in user
    const historyKey = `cleantrack_chat_history_${currentUser?.id || "guest"}`;

    // Messages State
    const [messages, setMessages] = useState([]);
    const [inputText, setInputText] = useState("");
    const [isTyping, setIsTyping] = useState(false);

    const messagesEndRef = useRef(null);

    // Current Localized Labels
    const labels = CHAT_LABELS[lang] || CHAT_LABELS.en;

    // Save language change to i18n & localStorage
    const handleLanguageChange = (e) => {
        const newLang = e.target.value;
        setLang(newLang);
        i18n.changeLanguage(newLang);
        try {
            localStorage.setItem("cleantrack_language", newLang);
            document.documentElement.lang = newLang;
        } catch (err) {
            console.warn("Language save warning:", err);
        }
    };

    // Restore Chat History or Load Welcome Message
    useEffect(() => {
        try {
            const raw = localStorage.getItem(historyKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setMessages(parsed);
                    return;
                }
            }
        } catch (err) {
            console.warn("History load warning:", err);
        }

        // Default Welcome Message if no history exists
        setMessages([
            {
                id: "welcome-1",
                sender: "assistant",
                text: labels.welcome,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
        ]);
    }, [historyKey, lang]);

    // Save Messages History to localStorage
    useEffect(() => {
        if (messages.length > 0) {
            try {
                localStorage.setItem(historyKey, JSON.stringify(messages));
            } catch (err) {
                console.warn("History save warning:", err);
            }
        }
    }, [messages, historyKey]);

    // Auto-scroll to bottom of chat
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        if (isOpen) {
            scrollToBottom();
        }
    }, [messages, isTyping, isOpen]);

    // Handle Sending User Message
    const handleSendMessage = (textToSend) => {
        const queryText = typeof textToSend === "string" ? textToSend : inputText;
        if (!queryText || !queryText.trim()) return;

        const userMsg = {
            id: `user-${Date.now()}`,
            sender: "user",
            text: queryText.trim(),
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };

        setMessages((prev) => [...prev, userMsg]);
        setInputText("");
        setIsTyping(true);

        // Fetch real report data and generate response
        setTimeout(() => {
            const allReports = getAllReports();
            const responseData = generateAssistantResponse({
                message: queryText,
                lang,
                currentUser,
                reports: allReports,
                history: messages,
            });

            const assistantMsg = {
                id: `ai-${Date.now()}`,
                sender: "assistant",
                text: responseData.reply,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            };

            setMessages((prev) => [...prev, assistantMsg]);
            setIsTyping(false);
        }, 400);
    };

    // Clear Chat History
    const handleClearChat = () => {
        try {
            localStorage.removeItem(historyKey);
        } catch (err) {
            console.warn("Clear history warning:", err);
        }
        setMessages([
            {
                id: `welcome-${Date.now()}`,
                sender: "assistant",
                text: labels.welcome,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            },
        ]);
    };

    return (
        <div className="cleantrack-chat-widget">
            {/* FLOATING TOGGLE BUTTON */}
            <button
                className="chat-toggle-btn"
                onClick={() => setIsOpen(!isOpen)}
                aria-label={isOpen ? labels.minimize : "Open CleanTrack AI Chat"}
                title="CleanTrack AI Assistant"
            >
                {isOpen ? <X size={26} /> : <MessageSquare size={26} />}
                {!isOpen && <span className="chat-badge-dot" />}
            </button>

            {/* CHAT WINDOW */}
            {isOpen && (
                <div className="chat-window" role="dialog" aria-label={labels.title}>
                    {/* CHAT HEADER */}
                    <div className="chat-header">
                        <div className="chat-header-brand">
                            <div className="chat-avatar">
                                <Bot size={20} />
                            </div>
                            <div className="chat-header-title">
                                <h3>{labels.title}</h3>
                                <p style={{ margin: 0, fontSize: "11px", color: "#94a3b8" }}>{labels.subtitle}</p>
                            </div>
                        </div>

                        <div className="chat-header-actions">
                            {/* LANGUAGE SELECTOR */}
                            <select
                                className="lang-select-dropdown"
                                value={lang}
                                onChange={handleLanguageChange}
                                aria-label="Select Language"
                            >
                                {SUPPORTED_LANGUAGES.map((l) => (
                                    <option key={l.code} value={l.code}>
                                        {l.nativeName}
                                    </option>
                                ))}
                            </select>

                            <button
                                className="chat-icon-btn"
                                onClick={handleClearChat}
                                title={labels.clear}
                                aria-label={labels.clear}
                            >
                                <Trash2 size={16} />
                            </button>

                            <button
                                className="chat-icon-btn"
                                onClick={() => setIsOpen(false)}
                                title={labels.minimize}
                                aria-label={labels.minimize}
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    {/* CHAT MESSAGES BODY */}
                    <div className="chat-messages-body">
                        {messages.map((msg) => (
                            <div
                                key={msg.id}
                                className={`chat-msg-row ${msg.sender === "user" ? "user" : "assistant"}`}
                            >
                                {msg.sender === "assistant" && (
                                    <div className="chat-avatar" style={{ width: 28, height: 28, borderRadius: 8 }}>
                                        <Bot size={16} />
                                    </div>
                                )}

                                <div className="chat-bubble">
                                    {msg.text}
                                    <span className="msg-timestamp">{msg.timestamp}</span>
                                </div>
                            </div>
                        ))}

                        {/* SUGGESTED QUESTIONS BELOW INITIAL WELCOME */}
                        {messages.length === 1 && (
                            <div className="suggested-questions-box">
                                <span className="suggested-questions-title">{labels.suggestedTitle}</span>
                                {labels.suggested.map((question, idx) => (
                                    <button
                                        key={idx}
                                        className="suggested-pill-btn"
                                        onClick={() => handleSendMessage(question)}
                                    >
                                        💡 {question}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* TYPING INDICATOR */}
                        {isTyping && (
                            <div className="chat-msg-row assistant">
                                <div className="chat-avatar" style={{ width: 28, height: 28, borderRadius: 8 }}>
                                    <Bot size={16} />
                                </div>
                                <div className="typing-indicator">
                                    <span className="typing-dot" />
                                    <span className="typing-dot" />
                                    <span className="typing-dot" />
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* CHAT INPUT FOOTER */}
                    <form
                        className="chat-footer"
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleSendMessage(inputText);
                        }}
                    >
                        <input
                            type="text"
                            className="chat-input-field"
                            placeholder={labels.placeholder}
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            aria-label={labels.placeholder}
                        />

                        <button
                            type="submit"
                            className="chat-send-btn"
                            disabled={!inputText.trim()}
                            aria-label={labels.send}
                        >
                            <Send size={16} />
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}

export default MultilingualChat;
