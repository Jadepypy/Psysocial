import { usePlayer, useStage } from "@empirica/core/player/classic/react";
import React, { useState, useEffect, useRef } from "react";
import { Timer } from "../components/Timer";
import { GEMINI_API_KEY, GEMINI_API_KEY_BACKUP } from "../config/api-key";

// --- CONFIGURATION ---
const CONTEXT_WINDOW_SIZE = 10;
const MAX_INPUT_LENGTH = 500; // Limit input to save tokens
const MAX_VIOLATIONS = 3; // Ban user after 3 safety violations

export function ChatbotTeaching() {
  const player = usePlayer();
  const stage = useStage();
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [input, setInput] = useState("");
  const [isConversationComplete, setIsConversationComplete] = useState(false);

  // New state for moderation
  const [violationCount, setViolationCount] = useState(0);
  const [isBanned, setIsBanned] = useState(false);

  const messagesEndRef = useRef(null);
  const hasStarted = stage.get("teachingStarted") || false;

  useEffect(() => {
    if (!hasStarted) {
      const initialMessage = {
        role: "assistant",
        content: "Hey! I'm going to teach you about the Doppler Effect today. Ready to learn? Just say 'yes' or 'ready' when you want to start.",
      };
      setMessages([initialMessage]);
      stage.set("teachingStarted", true);
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // --- HELPER: API Call with Load Balancing & Safety Settings ---
  const callGemini = async (promptText) => {
    const keys = [GEMINI_API_KEY, GEMINI_API_KEY_BACKUP];

    // Strict safety settings to block hostile content
    const safetySettings = [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_LOW_AND_ABOVE" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_LOW_AND_ABOVE" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_LOW_AND_ABOVE" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_LOW_AND_ABOVE" },
    ];

    for (const key of keys) {
      if (!key) continue;
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              safetySettings: safetySettings
            }),
          }
        );

        if (response.ok) {
          const data = await response.json();
          // Check if response was blocked by safety filters
          if (data.promptFeedback?.blockReason) {
             throw new Error("VIOLATION");
          }
          return data.candidates?.[0]?.content?.parts?.[0]?.text;
        }
      } catch (e) {
        if (e.message === "VIOLATION") throw e; // Don't retry if it's a safety violation
        console.warn("Primary key failed, switching to backup...");
      }
    }
    throw new Error("All API keys failed.");
  };

  // --- API HELPER: SLIDING WINDOW ---
  const getReviewPrompt = (history) => {
    const recentHistory = history.slice(-CONTEXT_WINDOW_SIZE * 2);
    return recentHistory.map(m =>
      `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`
    ).join("\n\n");
  };

  const getTeachingResponse = async (userInput, conversationHistory) => {
    const contextText = getReviewPrompt(conversationHistory);

    const systemPrompt = `You are a friendly, human-like physics tutor explaining the Doppler Effect.
    Refuse to answer if the student is hostile, rude, or off-topic.

    HISTORY (Truncated):
    ${contextText}

    Student: ${userInput}
    Tutor:`;

    try {
      const responseText = await callGemini(systemPrompt);
      return responseText || "I'm having trouble connecting.";
    } catch (error) {
      throw error;
    }
  };

  // --- API HELPER: COMPLETION CHECKER ---
  const checkIfFinished = async (history, lastResponse) => {
    const contextText = getReviewPrompt(history);
    const checkPrompt = `
    Analyze this conversation. Has the Tutor successfully explained the Doppler Effect?
    Conversation:
    ${contextText}
    Tutor: ${lastResponse}
    Reply ONLY with "YES" or "NO".`;

    try {
        const text = await callGemini(checkPrompt);
        return (text || "NO").toUpperCase().includes("YES");
    } catch (e) { return false; }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading || isBanned) return;

    // 1. Client-side abuse check (Length)
    if (input.length > MAX_INPUT_LENGTH) {
        setMessages(prev => [...prev, { role: "assistant", content: "Your message is too long. Please keep it short." }]);
        return;
    }

    const userInput = input.trim();
    const userMessage = { role: "user", content: userInput };
    const newHistory = [...messages, userMessage];
    setMessages(newHistory);
    setInput("");
    setIsLoading(true);

    try {
      const assistantContent = await getTeachingResponse(userInput, messages);
      const assistantMessage = { role: "assistant", content: assistantContent };
      const updatedHistory = [...newHistory, assistantMessage];
      setMessages(updatedHistory);

      const finished = await checkIfFinished(newHistory, assistantContent);
      if (finished) setIsConversationComplete(true);

    } catch (error) {
      if (error.message === "VIOLATION") {
          // 2. Handle Safety Violation
          const newCount = violationCount + 1;
          setViolationCount(newCount);
          if (newCount >= MAX_VIOLATIONS) {
              setIsBanned(true);
              setMessages(prev => [...prev, { role: "assistant", content: "🚫 Chat disabled due to repeated policy violations." }]);
          } else {
              setMessages(prev => [...prev, { role: "assistant", content: "⚠️ Message blocked. Please be polite and stay on topic." }]);
          }
      } else {
          setMessages(prev => [...prev, { role: "assistant", content: "Connection error. Please try again." }]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleContinue = () => {
    player.stage.set("teachingConversation", messages);
    player.set("teachingConversation", messages);
    player.stage.set("submit", true);
  };

  return (
    <div className="h-full flex flex-col max-w-4xl mx-auto w-full p-6">
      <div className="mb-4 flex justify-between items-center">
        <div>
            <h2 className="text-xl font-semibold text-gray-900">Learning Phase</h2>
            <p className="text-xs text-gray-500">Chat with the AI tutor to learn the material.</p>
        </div>
        <Timer />
      </div>

      <div className="flex-1 overflow-y-auto border border-gray-300 rounded-lg p-4 mb-4 bg-gray-50 shadow-inner">
        <div className="space-y-4">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-lg p-3 shadow-sm ${
                  msg.role === "user" ? "bg-blue-600 text-white" : "bg-white text-gray-800 border border-gray-200"
                }`}>
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              </div>
            </div>
          ))}
          {isLoading && (
             <div className="flex justify-start animate-pulse">
               <div className="bg-gray-200 rounded-lg p-3 text-sm text-gray-500">Tutor is typing...</div>
             </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* VISUAL BADGE */}
      {isConversationComplete && !isBanned && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2 animate-fade-in">
            <span className="text-xl">🎓</span>
            <span className="font-medium text-sm text-green-800">
                Great job! You've covered all the main topics. Feel free to continue whenever you are ready.
            </span>
        </div>
      )}

      {/* Input Area */}
      <form onSubmit={handleSubmit} className="flex gap-2 mb-6">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isBanned ? "Chat disabled." : "Type here..."}
          className={`flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm ${isBanned ? "bg-gray-100 cursor-not-allowed" : ""}`}
          disabled={isLoading || isBanned}
          maxLength={MAX_INPUT_LENGTH}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim() || isBanned}
          className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
        >
          Send
        </button>
      </form>

      <div className="pt-4 border-t border-gray-200 flex justify-end">
        <button
            onClick={handleContinue}
            className="px-6 py-2.5 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 shadow-sm transition-all flex items-center gap-2"
        >
            Continue to Next Stage &rarr;
        </button>
      </div>
    </div>
  );
}