import React, { useEffect, useRef, useState } from "react";
import { Send, Camera, Globe, ImagePlus, Trash2, ExternalLink } from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import type { Language, SimulationMode } from "../data/astronomyData";

export interface TutorMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imagePreview?: string;
  sources?: Array<{ url: string; title?: string }>;
}

export interface SimActionDirective {
  mode?: SimulationMode;
  bodyId?: string;
  moonAngleDeg?: number;
  stellarMassSolar?: number;
  planetRadiusEarth?: number;
}

interface TutorPanelProps {
  language: Language;
  messages: TutorMessage[];
  setMessages: React.Dispatch<React.SetStateAction<TutorMessage[]>>;
  isStreaming: boolean;
  setIsStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  simulationContext: {
    mode: SimulationMode;
    selectedBodyId: string;
    selectedBodyName: string;
    moonAngleDeg: number;
    stellarMassSolar: number;
    planetRadiusEarth: number;
    orbitalPeriodDays: number;
    timeScale: number;
    blackHoleMassSolar?: number;
  };
  onApplySimAction: (action: SimActionDirective) => void;
  onCaptureCanvas: () => string | null;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}

function stripSimAction(rawText: string): {
  cleanText: string;
  action: SimActionDirective | null;
} {
  const match = rawText.match(/\[\[SIM_ACTION:(\{[\s\S]*?\})\]\]/);
  if (!match) {
    // Also hide partial trailing directive while streaming
    const partialIdx = rawText.indexOf("[[SIM_ACTION:");
    if (partialIdx !== -1) {
      return { cleanText: rawText.slice(0, partialIdx).trimEnd(), action: null };
    }
    return { cleanText: rawText, action: null };
  }
  let parsed: SimActionDirective | null = null;
  try {
    parsed = JSON.parse(match[1]) as SimActionDirective;
  } catch {
    parsed = null;
  }
  const cleanText = rawText.replace(match[0], "").trim();
  return { cleanText, action: parsed };
}

export const TutorPanel: React.FC<TutorPanelProps> = ({
  language,
  messages,
  setMessages,
  isStreaming,
  setIsStreaming,
  simulationContext,
  onApplySimAction,
  onCaptureCanvas,
  pendingPrompt,
  onClearPendingPrompt,
  inputRef,
}) => {
  const [input, setInput] = useState("");
  const [deepSearch, setDeepSearch] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{
    base64: string;
    mimeType: string;
    preview: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  const sendMessage = async (
    overrideText?: string,
    overrideImage?: { base64: string; mimeType: string; preview: string } | null
  ) => {
    const promptText = (overrideText ?? input).trim();
    const imgToSend = overrideImage !== undefined ? overrideImage : attachedImage;
    if ((!promptText && !imgToSend) || isStreaming) return;

    setErrorMsg(null);
    if (!overrideText) setInput("");
    if (overrideImage === undefined) setAttachedImage(null);

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now() + 1}`;

    const historyPayload = messages
      .filter((m) => m.text.trim().length > 0)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        text:
          promptText ||
          (language === "uz" ? "Ushbu observatoriya tasvirini tahlil qil." : "Analyze this observatory snapshot."),
        imagePreview: imgToSend?.preview,
      },
      {
        id: assistantMsgId,
        role: "assistant",
        text: "",
      },
    ]);

    setIsStreaming(true);
    let accumulated = "";
    let appliedAction = false;

    try {
      const response = await fetch("/api/tutor/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: promptText,
          history: historyPayload,
          simulationContext,
          language,
          deepSearch,
          imageBase64: imgToSend?.base64,
          imageMimeType: imgToSend?.mimeType,
        }),
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server xatosi: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const chunk of events) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;

          const data = JSON.parse(payloadStr) as {
            type: "delta" | "sources" | "done" | "error";
            text?: string;
            sources?: Array<{ url: string; title?: string }>;
            error?: string;
          };

          if (data.type === "error") {
            throw new Error(data.error || "AI javob berishda xatolik yuz berdi.");
          }

          if (data.type === "delta" && data.text) {
            accumulated += data.text;
            const { cleanText, action } = stripSimAction(accumulated);
            if (action && !appliedAction) {
              appliedAction = true;
              onApplySimAction(action);
            }
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, text: cleanText } : m))
            );
          }

          if (data.type === "sources" && data.sources) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, sources: data.sources } : m))
            );
          }
        }
      }

      const { cleanText, action } = stripSimAction(accumulated);
      if (action && !appliedAction) {
        onApplySimAction(action);
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                text:
                  cleanText ||
                  (language === "uz"
                    ? "Kechirasiz, javob shakllantirilmadi. Qayta urinib ko'ring."
                    : "Could not generate a response. Please try again."),
              }
            : m
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tarmoq xatoligi";
      setErrorMsg(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId || m.text.length > 0));
    } finally {
      setIsStreaming(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt && !isStreaming) {
      const text = pendingPrompt;
      onClearPendingPrompt();
      void sendMessage(text, null);
    }
  }, [pendingPrompt, isStreaming]);

  const handleAnalyzeSnapshot = () => {
    const dataUrl = onCaptureCanvas();
    if (!dataUrl) return;
    const promptText =
      language === "uz"
        ? `Hozirgi observatoriya ekranidagi (${simulationContext.mode}) holatni ilmiy jihatdan tahlil qilib tushuntirib ber.`
        : `Analyze and explain the physics shown in this current observatory view (${simulationContext.mode}).`;
    void sendMessage(promptText, {
      base64: dataUrl,
      mimeType: "image/png",
      preview: dataUrl,
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setAttachedImage({
        base64: result,
        mimeType: file.type || "image/jpeg",
        preview: result,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const quickPrompts =
    language === "uz"
      ? [
          `${simulationContext.selectedBodyName} haqida asosiy faktlar`,
          "Kepler 3-qonunini sodda tushuntir",
          "Oy tutilishi qanday sodir bo'ladi?",
          "Qora tuynukda vaqt nega sekinlashadi?",
        ]
      : [
          `Key physics of ${simulationContext.selectedBodyName}`,
          "Explain Kepler's 3rd Law intuitively",
          "How do lunar eclipses occur?",
          "Why does time slow near a black hole?",
        ];

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Quick Prompts + Controls Bar */}
      <div className="px-4 py-2.5 border-b border-slate-800/90 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAnalyzeSnapshot}
            disabled={isStreaming}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-800/90 text-cyan-300 hover:bg-slate-800 hover:text-cyan-200 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{language === "uz" ? "Ekranni tahlil qil" : "Analyze View"}</span>
          </button>
          <button
            type="button"
            onClick={() => setDeepSearch((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              deepSearch
                ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300"
                : "bg-transparent border-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{language === "uz" ? "Jonli qidiruv" : "Web Search"}</span>
          </button>
        </div>
        {messages.length > 1 && (
          <button
            type="button"
            onClick={() => setMessages((prev) => prev.slice(0, 1))}
            disabled={isStreaming}
            title={language === "uz" ? "Suhbatni tozalash" : "Clear chat"}
            className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div className="text-[11px] font-mono text-slate-400 mb-1">
              {msg.role === "user"
                ? language === "uz"
                  ? "Siz"
                  : "You"
                : language === "uz"
                ? "AI Astronomiya Ustoz"
                : "AI Astronomy Mentor"}
            </div>
            <div
              className={`max-w-[92%] rounded-lg px-3.5 py-2.5 border ${
                msg.role === "user"
                  ? "bg-cyan-950/35 border-cyan-500/30 text-slate-100"
                  : "bg-[#0F141F] border-slate-800 text-slate-200"
              }`}
            >
              {msg.imagePreview && (
                <img
                  src={msg.imagePreview}
                  alt="Observatory attachment"
                  referrerPolicy="no-referrer"
                  className="mb-2.5 max-h-40 rounded border border-slate-700 object-cover"
                />
              )}
              {msg.text ? (
                msg.role === "assistant" ? (
                  <MarkdownRenderer content={msg.text} />
                ) : (
                  <p className="text-[14px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                )
              ) : (
                <span className="text-xs font-mono text-cyan-400">
                  {language === "uz" ? "Hisoblanmoqda..." : "Thinking..."}
                </span>
              )}

              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-800 flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
                  <span className="text-slate-400 font-mono">
                    {language === "uz" ? "Manbalar:" : "Sources:"}
                  </span>
                  {msg.sources.slice(0, 4).map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
                    >
                      <span className="truncate max-w-[160px]">{src.title || src.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Contextual Quick Chips */}
      <div className="px-4 py-2 border-t border-slate-800/70 flex items-center gap-2 overflow-x-auto">
        {quickPrompts.map((qp, i) => (
          <button
            key={i}
            type="button"
            disabled={isStreaming}
            onClick={() => void sendMessage(qp)}
            className="px-2.5 py-1 rounded bg-[#0F141F] border border-slate-800 hover:border-cyan-500/50 text-xs text-slate-300 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Composer */}
      <div className="p-3 border-t border-slate-800 bg-[#0B0F17]">
        {attachedImage && (
          <div className="mb-2 flex items-center gap-2 bg-[#0F141F] border border-slate-800 rounded p-1.5 w-fit">
            <img
              src={attachedImage.preview}
              alt="Upload preview"
              referrerPolicy="no-referrer"
              className="w-10 h-10 object-cover rounded"
            />
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              className="text-xs text-slate-400 hover:text-rose-300 px-1.5"
            >
              ×
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isStreaming}
            title={language === "uz" ? "Rasm yuklash" : "Attach image"}
            className="p-2.5 rounded-lg border border-slate-800 bg-[#0F141F] text-slate-300 hover:text-white hover:border-slate-700 transition-colors shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <textarea
            ref={inputRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              language === "uz"
                ? "Astronomiyadan istalgan savol bering... (masalan: Marsni ko'rsat)"
                : "Ask anything about astronomy... (e.g. Show me Mars)"
            }
            className="flex-1 resize-none rounded-lg border border-slate-800 bg-[#0F141F] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/70"
          />
          <button
            type="button"
            disabled={isStreaming || (!input.trim() && !attachedImage)}
            onClick={() => void sendMessage()}
            className="px-4 py-2.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{language === "uz" ? "Yuborish" : "Send"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
