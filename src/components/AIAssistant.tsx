import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Mic,
  MicOff,
  Upload,
  Copy,
  Check,
  Languages,
  FileText,
  Volume2,
  RefreshCw,
  Loader2,
  Cpu,
  HelpCircle,
  Globe,
  ExternalLink
} from 'lucide-react';
import { ChatMessage } from '../types/browser';

interface AIAssistantProps {
  chatHistory: ChatMessage[];
  onSendMessage: (message: string, mode: 'chat' | 'translate' | 'summarize' | 'search') => Promise<void>;
  currentTabContent?: { title: string; body: string };
}

export const AIAssistant: React.FC<AIAssistantProps> = ({
  chatHistory,
  onSendMessage,
  currentTabContent,
}) => {
  const [inputPrompt, setInputPrompt] = useState('');
  const [activeMode, setActiveMode] = useState<'chat' | 'translate' | 'summarize' | 'search'>('search');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [transcriptionStatus, setTranscriptionStatus] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isLoading]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputPrompt.trim() || isLoading) return;

    const message = inputPrompt.trim();
    setInputPrompt('');
    setIsLoading(true);
    try {
      await onSendMessage(message, activeMode);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSpeak = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ar-SA';
      window.speechSynthesis.speak(utterance);
    }
  };

  // Live Microphone Recording & Gemini 3.5 Transcribe
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        // Stop audio tracks
        stream.getTracks().forEach((track) => track.stop());
        await sendAudioForTranscription(audioBlob);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (error: any) {
      console.error('Microphone error:', error);
      setTranscriptionStatus('تعذر الوصول إلى الميكروفون. يرجى التحقق من أذونات المتصفح.');
      setTimeout(() => setTranscriptionStatus(null), 3500);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const sendAudioForTranscription = async (blob: Blob) => {
    setTranscriptionStatus('جارٍ التفريغ الصوتي عبر Gemini 3.5 Transcribe...');
    setIsLoading(true);
    try {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        const base64Data = reader.result as string;
        const res = await fetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioData: base64Data,
            mimeType: blob.type || 'audio/webm',
          }),
        });
        const data = await res.json();
        if (data.transcript) {
          setInputPrompt(data.transcript);
          setTranscriptionStatus(null);
        } else {
          setTranscriptionStatus('لم يتم استخراج نص واضح من التسجيل');
          setTimeout(() => setTranscriptionStatus(null), 3000);
        }
        setIsLoading(false);
      };
    } catch (err: any) {
      console.error(err);
      setTranscriptionStatus('فشل التفريغ الصوتي');
      setTimeout(() => setTranscriptionStatus(null), 3000);
      setIsLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    sendAudioForTranscription(file);
  };

  const handleSummarizeCurrentPage = () => {
    if (currentTabContent) {
      setActiveMode('summarize');
      const prompt = `لخص لي محتوى هذه الصفحة "${currentTabContent.title}":\n${currentTabContent.body}`;
      setInputPrompt(prompt);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0d1424] lg:border-r border-slate-800/80 w-full lg:w-80 xl:w-96 shrink-0 select-none text-right">
      {/* Header */}
      <div className="p-3.5 border-b border-slate-800/80 bg-[#0f172a]/90">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-gradient-to-tr from-sky-500 to-indigo-600 text-white shadow-sm">
              <Sparkles className="w-4 h-4 animate-spin-slow" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                <span>مساعد الذكاء الاصطناعي المدمج</span>
                <span className="text-[10px] font-mono text-sky-400 bg-sky-950/80 px-1.5 py-0.5 rounded border border-sky-800/40">
                  AI
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Alaghalab_mazanweep مساعد | متصل - معالجة محلية وسحابية
              </p>
            </div>
          </div>
        </div>

        {/* Quick Mode Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          <button
            onClick={() => setActiveMode('search')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1 ${
              activeMode === 'search'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>بحث الويب الحي</span>
          </button>

          <button
            onClick={() => setActiveMode('translate')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1 ${
              activeMode === 'translate'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Languages className="w-3 h-3" />
            <span>ترجمة فورية</span>
          </button>

          <button
            onClick={() => {
              setActiveMode('summarize');
              handleSummarizeCurrentPage();
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1 ${
              activeMode === 'summarize'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="w-3 h-3" />
            <span>تلخيص المقالات</span>
          </button>

          <button
            onClick={() => setActiveMode('chat')}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1 ${
              activeMode === 'chat'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <HelpCircle className="w-3 h-3" />
            <span>إجابة الاستفسارات</span>
          </button>
        </div>
      </div>

      {/* Transcription Status Banner if active */}
      {transcriptionStatus && (
        <div className="px-3 py-1.5 bg-indigo-950/80 border-b border-indigo-800/50 text-[11px] text-indigo-300 flex items-center gap-2">
          <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />
          <span>{transcriptionStatus}</span>
        </div>
      )}

      {/* Messages List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {chatHistory.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[94%] rounded-2xl p-3 text-xs leading-relaxed space-y-2 ${
                  isUser
                    ? 'bg-sky-950/70 border border-sky-800/50 text-sky-100 rounded-tr-none'
                    : 'bg-slate-900/90 border border-slate-800 text-slate-200 rounded-tl-none shadow-sm'
                }`}
              >
                {/* Header label */}
                <div className="flex items-center justify-between text-[10px] text-slate-400 pb-1 border-b border-white/5">
                  <span className="font-semibold text-sky-400">
                    {isUser ? 'أنت' : 'مساعد Alaghalab'}
                  </span>
                  <span>{msg.timestamp}</span>
                </div>

                {/* Content body */}
                <div className="whitespace-pre-line font-sans text-[12px]">
                  {msg.content}
                </div>

                {/* Grounded web search sources */}
                {!isUser && msg.sources && msg.sources.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <span className="text-[10px] font-semibold text-emerald-400 block">
                      المصادر المباشرة:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sources.slice(0, 5).map((src, idx) => (
                        <a
                          key={`${src.url}-${idx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] text-sky-300 max-w-full truncate transition"
                        >
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate max-w-[160px]">{src.title || src.domain}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action buttons for assistant messages */}
                {!isUser && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5 text-[11px]">
                    <button
                      onClick={() => handleCopyText(msg.content, msg.id)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1 transition"
                      title="نسخ النص"
                    >
                      {copiedId === msg.id ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>نسخ النص</span>
                    </button>

                    <button
                      onClick={() => handleSpeak(msg.content)}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1 transition"
                      title="استماع صوتي"
                    >
                      <Volume2 className="w-3 h-3 text-sky-400" />
                      <span>استماع</span>
                    </button>

                    <button
                      onClick={() => {
                        setActiveMode('translate');
                        setInputPrompt(`ترجم إلى الإنجليزية: "${msg.content.slice(0, 150)}..."`);
                      }}
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1 transition"
                    >
                      <span>ترجمة للإنجليزية</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-sky-400 w-fit">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>جارٍ التفكير ومعالجة الطلب...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Microphone Recording Banner if recording */}
      {isRecording && (
        <div className="p-2.5 bg-rose-950/80 border-t border-rose-800 flex items-center justify-between text-xs text-rose-200 animate-pulse">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
            <span>جارٍ التسجيل الصوتي ({recordingTime} ثانية)...</span>
          </div>
          <button
            onClick={stopRecording}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold shadow-sm"
          >
            إيقاف وتفريغ النص
          </button>
        </div>
      )}

      {/* Input Form */}
      <div className="p-3 border-t border-slate-800/80 bg-[#0f172a]">
        <form onSubmit={handleSubmit} className="relative">
          <textarea
            rows={2}
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              activeMode === 'search'
                ? 'ابحث في الويب بشكل مباشر...'
                : activeMode === 'translate'
                ? 'اكتب نصاً لترجمته فوراً...'
                : activeMode === 'summarize'
                ? 'الصق نصاً أو مقالاً لتلخيصه...'
                : 'اسأل الذكاء الاصطناعي أو اطلب ترجمة...'
            }
            className="w-full bg-[#1e293b]/90 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 resize-none transition"
          />

          <div className="flex items-center justify-between mt-1.5 pt-1">
            <div className="flex items-center gap-1.5">
              {/* Voice Record Mic Button */}
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                className={`p-1.5 rounded-lg border transition ${
                  isRecording
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-slate-800 text-slate-300 hover:text-white border-slate-700'
                }`}
                title="تسجيل صوتي وتفريغ مباشر (Gemini 3.5 Transcribe)"
              >
                {isRecording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-sky-400" />}
              </button>

              {/* Upload Audio File */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white border border-slate-700 transition"
                title="تحميل ملف صوتي لتفريغه"
              >
                <Upload className="w-3.5 h-3.5 text-purple-400" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {/* Send Button */}
            <button
              type="submit"
              disabled={isLoading || !inputPrompt.trim()}
              className="px-3.5 py-1.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 disabled:opacity-40 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <span>أرسل</span>
              <Send className="w-3 h-3 -rotate-90" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
