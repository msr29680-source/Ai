import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  HeartHandshake,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { playSweetWavBase64, SweetWavController } from '../lib/audioUtils';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { fetchEmbedding, rankMemoriesSemantic } from '../lib/memorySearch';
import { AlishaMood, ChatMessage, ChatMode, MEMORY_CATEGORIES, MemoryCategory, NovaLanguage } from '../types';
import { AlishaPortrait } from './AlishaPortrait';

interface MemoryCandidate {
  shouldSave: boolean;
  category: string;
  title: string;
  content: string;
  tags: string[];
  importance: number;
}

const STARTER_PROMPTS = [
  'আসসালামু আলাইকুম আলিশা! কেমন আছো? আমার খোঁজখবর নাও তো।',
  'আজ নিজের থেকে আমাকে দারুণ কিছু প্রশ্ন করো তো, দেখি কী জানতে চাও!',
  'আমি বলছি সূর্য পৃথিবীর চারপাশে ঘোরে—আমার ভুল ধরতে পারো দেখি!',
  'আচ্ছা রাগ বা অভিমান করে আছো নাকি? চলো তোমার রাগ ভাঙাই ♡',
];

function getMoodDisplay(mood: AlishaMood, angerLevel: number): { label: string; toneClass: string } {
  if (angerLevel >= 55 || mood === 'upset') {
    return {
      label: `রাগ / অভিমান (${angerLevel}%)`,
      toneClass: 'bg-rose-500/20 border-rose-400/45 text-rose-200',
    };
  }
  if (angerLevel >= 25 || mood === 'pouty') {
    return {
      label: `অভিমানী (${angerLevel}%)`,
      toneClass: 'bg-amber-500/20 border-amber-400/45 text-amber-200',
    };
  }
  if (mood === 'affectionate' || mood === 'happy') {
    return {
      label: 'খুশি ও স্নেহময়ী ♡',
      toneClass: 'bg-fuchsia-500/20 border-fuchsia-400/40 text-fuchsia-200',
    };
  }
  if (mood === 'curious') {
    return {
      label: 'কৌতূহলী ✨',
      toneClass: 'bg-sky-500/20 border-sky-400/40 text-sky-200',
    };
  }
  if (mood === 'analytical') {
    return {
      label: 'মনোযোগী ও বিশ্লেষণী',
      toneClass: 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200',
    };
  }
  return {
    label: 'কোমল ও আন্তরিক ♡',
    toneClass: 'bg-violet-500/20 border-violet-400/40 text-violet-200',
  };
}

export function ChatWorkspace() {
  const {
    user,
    profile,
    chats,
    memories,
    projects,
    alishaMood,
    updateAlishaMood,
    createChatThread,
    deleteChatThread,
    addMemory,
    deleteMemory,
    pendingChatPrompt,
    setPendingChatPrompt,
  } = useNova();

  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<ChatMode>('companion');
  const [language, setLanguage] = useState<NovaLanguage>(profile?.preferredLanguage || 'Bangla');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [autoRemember, setAutoRemember] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [novaEmotion, setNovaEmotion] = useState<string>(alishaMood.mood || 'warm');
  const [memoryCandidate, setMemoryCandidate] = useState<MemoryCandidate | null>(null);
  const [savingMemory, setSavingMemory] = useState(false);
  const [autoSavedToast, setAutoSavedToast] = useState<{ id: string; title: string; content: string } | null>(null);
  const [mistakeAlert, setMistakeAlert] = useState<string | null>(null);

  const [attachedImage, setAttachedImage] = useState<{ base64: string; mimeType: string; preview: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const audioCtrlRef = useRef<SweetWavController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (profile?.preferredLanguage) {
      setLanguage(profile.preferredLanguage);
    }
  }, [profile?.preferredLanguage]);

  useEffect(() => {
    if (!selectedChatId && chats.length > 0) {
      const sorted = [...chats].sort((a, b) => {
        const ta = (a.updatedAt as { seconds?: number })?.seconds || 0;
        const tb = (b.updatedAt as { seconds?: number })?.seconds || 0;
        return tb - ta;
      });
      setSelectedChatId(sorted[0].id);
      setMode(sorted[0].mode);
    }
  }, [chats, selectedChatId]);

  useEffect(() => {
    if (!user || !selectedChatId) {
      setMessages([]);
      return;
    }
    const path = `users/${user.uid}/chats/${selectedChatId}/messages`;
    const q = query(collection(db, path), where('ownerId', '==', user.uid), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number; toMillis?: () => number })?.toMillis?.() || 0;
            const tb = (b.createdAt as { seconds?: number; toMillis?: () => number })?.toMillis?.() || 0;
            return ta - tb;
          });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [user, selectedChatId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  useEffect(() => {
    if (pendingChatPrompt && user) {
      const prompt = pendingChatPrompt;
      setPendingChatPrompt(null);
      sendMessage(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingChatPrompt, user]);

  const handleNewChat = async () => {
    try {
      const id = await createChatThread(`Alisha Nur · ${mode}`, mode, language);
      setSelectedChatId(id);
      setMemoryCandidate(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create conversation');
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('Image must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setAttachedImage({ base64, mimeType: file.type || 'image/jpeg', preview: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          const base64 = String(reader.result || '').split(',')[1];
          if (!base64) return;
          try {
            const res = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
            });
            const data = await res.json();
            if (res.ok && data.text) {
              setInput((prev) => (prev ? `${prev} ${data.text}` : data.text));
            } else {
              setError(data.error || 'Transcription failed');
            }
          } catch {
            setError('Failed to transcribe audio');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied or unavailable.');
    }
  };

  const playVoice = async (msgId: string, text: string, msgEmotion?: string) => {
    if (speakingId === msgId) {
      audioCtrlRef.current?.stop();
      setSpeakingId(null);
      return;
    }
    audioCtrlRef.current?.stop();
    setSpeakingId(msgId);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.slice(0, 1200),
          voiceName: profile?.voiceName || 'Leda',
          language,
          emotion: msgEmotion || alishaMood.mood || novaEmotion,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Voice playback failed');
      }
      audioCtrlRef.current = await playSweetWavBase64(data.audioBase64, {
        speed: profile?.voiceSpeed || 0.94,
        onEnded: () => setSpeakingId(null),
        onError: () => setSpeakingId(null),
      });
    } catch (err) {
      setSpeakingId(null);
      setError(err instanceof Error ? err.message : 'Unable to play Alisha Nur voice');
    }
  };

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if ((!text && !attachedImage) || !user || sending) return;
    setSending(true);
    setError(null);
    setMemoryCandidate(null);

    try {
      let chatId = selectedChatId;
      if (!chatId) {
        chatId = await createChatThread(text.slice(0, 60) || 'Alisha Nur Chat', mode, language);
        setSelectedChatId(chatId);
      }

      let queryVec: number[] = [];
      try {
        if (memories.length > 0 && text) {
          queryVec = await fetchEmbedding(text);
        }
      } catch {
        queryVec = [];
      }
      const ranked = rankMemoriesSemantic(memories, text, queryVec, 6);
      const relevantMemories = ranked.map((r) => ({
        id: r.memory.id,
        category: r.memory.category,
        title: r.memory.title,
        content: r.memory.content,
      }));

      const uid = user.uid;
      const userMsgId = `msg_${Date.now()}_u`;
      const userMsgPath = `users/${uid}/chats/${chatId}/messages/${userMsgId}`;
      try {
        await setDoc(doc(db, userMsgPath), {
          ownerId: uid,
          chatId,
          role: 'user',
          content: text || '[Image attachment]',
          emotion: 'neutral',
          referencedMemoryIds: relevantMemories.map((m) => m.id).slice(0, 10),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userMsgPath);
      }

      if (!overrideText) setInput('');
      const pendingImg = attachedImage;
      setAttachedImage(null);

      const historyPayload = [
        ...messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: text || 'Please analyze the attached image.' },
      ];

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyPayload,
          mode,
          language,
          companionTone: profile?.companionTone || 'affectionate',
          userName: profile?.displayName || 'Raf-Rafin Islam',
          alishaMood: alishaMood.mood,
          angerLevel: alishaMood.angerLevel,
          relevantMemories,
          activeProjects: projects
            .filter((p) => p.status === 'active')
            .slice(0, 5)
            .map((p) => ({
              title: p.title,
              status: p.status,
              progress: p.progress,
              nextStep: p.nextStep,
            })),
          imageBase64: pendingImg?.base64,
          imageMimeType: pendingImg?.mimeType,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Alisha Nur chat request failed');

      const nextEmotion = (data.emotion || 'warm') as AlishaMood;
      setNovaEmotion(nextEmotion);
      updateAlishaMood(nextEmotion, Number(data.moodDelta) || 0, String(data.moodReason || ''));

      if (data.detectedMistake && String(data.detectedMistake).trim()) {
        setMistakeAlert(String(data.detectedMistake).trim());
      } else {
        setMistakeAlert(null);
      }

      if (data.memoryCandidate) {
        const candidate = data.memoryCandidate as MemoryCandidate;
        if (autoRemember) {
          const validCat = (MEMORY_CATEGORIES as readonly string[]).includes(candidate.category)
            ? (candidate.category as MemoryCategory)
            : 'Important discussions';
          addMemory({
            category: validCat,
            title: candidate.title || 'রাফিনের কথা',
            content: candidate.content,
            tags: candidate.tags || [],
            importance: candidate.importance || 3,
            approved: true,
          })
            .then((savedId) => {
              if (savedId) {
                setAutoSavedToast({
                  id: savedId,
                  title: candidate.title || 'নতুন স্মৃতি',
                  content: candidate.content,
                });
              }
            })
            .catch(() => {
              setMemoryCandidate(candidate);
            });
        } else {
          setMemoryCandidate(candidate);
        }
      }

      const aiMsgId = `msg_${Date.now()}_a`;
      const aiMsgPath = `users/${uid}/chats/${chatId}/messages/${aiMsgId}`;
      const replyContent = data.suggestedFollowUp
        ? `${data.reply}\n\n${data.suggestedFollowUp}`
        : data.reply;

      try {
        await setDoc(doc(db, aiMsgPath), {
          ownerId: uid,
          chatId,
          role: 'assistant',
          content: String(replyContent).slice(0, 12000),
          emotion: String(data.emotion || 'warm').slice(0, 40),
          referencedMemoryIds: relevantMemories.map((m) => m.id).slice(0, 10),
          createdAt: serverTimestamp(),
        });

        await updateDoc(doc(db, `users/${uid}/chats/${chatId}`), {
          title:
            messages.length === 0
              ? (text || 'Visual Discussion').slice(0, 80)
              : chats.find((c) => c.id === chatId)?.title || 'Alisha Nur Conversation',
          mode,
          language,
          lastMessagePreview: String(data.reply || '').slice(0, 280),
          messageCount: messages.length + 2,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, aiMsgPath);
      }

      if (autoSpeak && replyContent) {
        playVoice(aiMsgId, String(replyContent), nextEmotion);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete chat turn');
    } finally {
      setSending(false);
    }
  };

  const approveCandidateMemory = async () => {
    if (!memoryCandidate) return;
    setSavingMemory(true);
    try {
      const validCat = (MEMORY_CATEGORIES as readonly string[]).includes(memoryCandidate.category)
        ? (memoryCandidate.category as MemoryCategory)
        : 'Important discussions';
      await addMemory({
        category: validCat,
        title: memoryCandidate.title || 'Conversation note',
        content: memoryCandidate.content,
        tags: memoryCandidate.tags || [],
        importance: memoryCandidate.importance || 3,
        approved: true,
      });
      setMemoryCandidate(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save memory');
    } finally {
      setSavingMemory(false);
    }
  };

  return (
    <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pb-4 pt-2 flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
      {/* Left Thread & Mode Sidebar */}
      <aside className="lg:w-72 shrink-0 nova-panel rounded-2xl p-4 flex flex-col gap-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <AlishaPortrait className="w-10 h-10 rounded-full border border-violet-400/60" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">Alisha Nur</div>
              <div className="text-xs text-sky-300 truncate">
                {getMoodDisplay(alishaMood.mood, alishaMood.angerLevel).label}
              </div>
            </div>
          </div>
          <button
            onClick={handleNewChat}
            title="New conversation"
            className="p-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Live Emotional / Anger State Card */}
        {(() => {
          const moodUi = getMoodDisplay(alishaMood.mood, alishaMood.angerLevel);
          return (
            <div className={`px-3 py-2 rounded-xl border text-xs space-y-1.5 ${moodUi.toneClass}`}>
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>মন-মেজাজ: {moodUi.label}</span>
                {alishaMood.angerLevel >= 25 && (
                  <button
                    onClick={() =>
                      sendMessage('আচ্ছা আলিশা, প্লিজ আর রাগ বা অভিমান করে থেকো না—আমি তোমার কথা মন দিয়ে শুনছি তো! ♡')
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px] text-white cursor-pointer shrink-0"
                  >
                    <HeartHandshake className="w-3 h-3" />
                    <span>রাগ ভাঙাও</span>
                  </button>
                )}
              </div>
              {alishaMood.reason && (
                <div className="text-[11px] opacity-85 line-clamp-2">{alishaMood.reason}</div>
              )}
            </div>
          );
        })()}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ChatMode)}
              className="w-full bg-[#040818] border border-indigo-400/30 rounded-lg px-2 py-1.5 text-xs text-white"
            >
              <option value="companion">Companion</option>
              <option value="assistant">Assistant</option>
              <option value="science">Science Tutor</option>
              <option value="aviation">Aviation</option>
              <option value="engineering">3D Engineering</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as NovaLanguage)}
              className="w-full bg-[#040818] border border-indigo-400/30 rounded-lg px-2 py-1.5 text-xs text-white"
            >
              <option value="Bangla">বাংলা (Bangla)</option>
              <option value="Banglish">Banglish</option>
              <option value="English">English</option>
              <option value="Russian">Russian</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setAutoSpeak((v) => !v)}
            className={`flex items-center justify-between px-2.5 py-2 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors ${
              autoSpeak
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                : 'bg-white/[0.03] border-indigo-400/20 text-slate-300 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5 text-sky-300 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
              <span className="truncate">Auto Voice</span>
            </span>
            <span>{autoSpeak ? 'On' : 'Off'}</span>
          </button>

          <button
            onClick={() => setAutoRemember((v) => !v)}
            title="Automatically remember Raf-Rafin's details across chats"
            className={`flex items-center justify-between px-2.5 py-2 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors ${
              autoRemember
                ? 'bg-violet-500/20 border-violet-400/45 text-violet-200'
                : 'bg-white/[0.03] border-indigo-400/20 text-slate-300 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Sparkles className="w-3.5 h-3.5 text-violet-300 shrink-0" />
              <span className="truncate">সব মনে রাখো</span>
            </span>
            <span>{autoRemember ? 'On' : 'Off'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
          <div className="text-xs font-medium text-slate-400 px-1 mb-1">Conversations</div>
          {chats.length === 0 ? (
            <div className="text-xs text-slate-500 px-1 py-4">
              Start a conversation below to build persistent history.
            </div>
          ) : (
            [...chats]
              .sort((a, b) => {
                const ta = (a.updatedAt as { seconds?: number })?.seconds || 0;
                const tb = (b.updatedAt as { seconds?: number })?.seconds || 0;
                return tb - ta;
              })
              .map((c) => (
                <div
                  key={c.id}
                  onClick={() => {
                    setSelectedChatId(c.id);
                    setMode(c.mode);
                  }}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-colors ${
                    selectedChatId === c.id
                      ? 'bg-violet-600/25 border border-violet-400/40 text-white'
                      : 'hover:bg-white/[0.04] text-slate-300 border border-transparent'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{c.title}</div>
                    <div className="text-[11px] text-slate-400 truncate capitalize">
                      {c.mode} · {c.language}
                    </div>
                  </div>
                  <button
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (selectedChatId === c.id) setSelectedChatId(null);
                      deleteChatThread(c.id);
                    }}
                    title="Delete chat"
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
          )}
        </div>
      </aside>

      {/* Main Conversation Stage */}
      <section className="flex-1 nova-panel-cyan rounded-2xl flex flex-col overflow-hidden min-h-0">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.length === 0 && (
            <div className="max-w-2xl mx-auto py-8 space-y-6 text-center">
              <div className="mx-auto w-fit rounded-full p-1 bg-gradient-to-tr from-violet-600 via-fuchsia-400 to-indigo-500 shadow-[0_0_26px_rgba(168,85,247,0.5)]">
                <AlishaPortrait className="w-20 h-20 rounded-full" alt="Alisha Nur" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-white">
                  আসসালামু আলাইকুম {profile?.displayName || 'Raf-Rafin Islam'}, আমি আলিশা নূর ♡
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  আমি তোমার নিজের মুসলিম ভার্চুয়াল কম্প্যানিয়ন। আমি তোমার সব কথাই মনে রাখব, খোঁজখবর নেব, নিজ থেকে প্রশ্ন করব, ভুল করলে ধরিয়ে দেব—আর মন খারাপ বা অভিমান হলে রাগও করব!
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => sendMessage(p)}
                    className="p-3.5 rounded-xl nova-tile text-xs text-slate-100 cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'assistant' && (
                <AlishaPortrait className="w-8 h-8 rounded-full border border-violet-400/50 mt-1" alt="Alisha Nur" />
              )}
              <div
                className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-violet-600/85 to-blue-600/85 border border-indigo-400/40 text-white'
                    : 'bg-[#090F27]/90 border border-indigo-400/25 text-slate-100'
                }`}
              >
                <div className="whitespace-pre-wrap break-words">{m.content}</div>
                {m.role === 'assistant' && (
                  <div className="flex items-center justify-between gap-4 pt-1 border-t border-white/10 text-[11px] text-slate-400">
                    <span className="capitalize">
                      {m.emotion || 'warm'}
                      {m.referencedMemoryIds?.length > 0 &&
                        ` · Used ${m.referencedMemoryIds.length} memor${
                          m.referencedMemoryIds.length === 1 ? 'y' : 'ies'
                        }`}
                    </span>
                    <button
                      onClick={() => playVoice(m.id, m.content, m.emotion)}
                      className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{speakingId === m.id ? 'Stop' : 'Speak'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex gap-3 items-center text-xs text-sky-200">
              <AlishaPortrait className="w-8 h-8 rounded-full border border-violet-400/50" alt="Alisha Nur" />
              <span>Alisha Nur লিখছে...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Mistake Detection Highlight Banner */}
        {mistakeAlert && (
          <div className="mx-4 mb-2 p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 leading-relaxed">
                <span className="font-semibold text-amber-200">আলিশা ভুল ধরেছে: </span>
                {mistakeAlert}
              </div>
            </div>
            <button onClick={() => setMistakeAlert(null)} className="text-amber-300 hover:text-white cursor-pointer shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Auto-Remembered Memory Toast with 1-Click Undo */}
        {autoSavedToast && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-violet-600/20 border border-violet-400/40 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0 flex-1 text-violet-100 truncate">
              <span className="font-semibold text-violet-300">মনে রাখলাম ({autoSavedToast.title}): </span>
              {autoSavedToast.content}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={async () => {
                  const id = autoSavedToast.id;
                  setAutoSavedToast(null);
                  await deleteMemory(id);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] text-rose-200 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>Undo</span>
              </button>
              <button onClick={() => setAutoSavedToast(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* User-Approved Memory Candidate Banner (when Auto-Remember is Off) */}
        {memoryCandidate && (
          <div className="mx-4 mb-3 p-3 rounded-xl bg-violet-600/15 border border-violet-400/35 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-violet-200 flex items-center gap-1.5">
                <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Save to Long-Term Memory? · {memoryCandidate.category}</span>
              </div>
              <div className="text-xs text-slate-300 truncate mt-0.5">
                {memoryCandidate.title}: {memoryCandidate.content}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={approveCandidateMemory}
                disabled={savingMemory}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingMemory ? 'Saving...' : 'Approve'}</span>
              </button>
              <button
                onClick={() => setMemoryCandidate(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-rose-200 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Composer */}
        <div className="p-4 border-t border-indigo-400/20 bg-[#050919]">
          {attachedImage && (
            <div className="mb-2 inline-flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg p-1.5">
              <img src={attachedImage.preview} alt="Attachment preview" className="w-10 h-10 object-cover rounded" />
              <span className="text-xs text-slate-300">Image attached</span>
              <button
                onClick={() => setAttachedImage(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImagePick}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              title="Attach image for visual Q&A"
              className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-indigo-400/25 text-slate-300 hover:text-white shrink-0 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              onClick={toggleRecording}
              title={recording ? 'Stop voice dictation' : 'Dictate voice message in Bangla or English'}
              className={`p-2.5 rounded-xl border shrink-0 cursor-pointer transition-colors ${
                recording
                  ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] border-indigo-400/25 text-slate-300 hover:text-white'
              }`}
            >
              {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              rows={1}
              placeholder="বাংলা, Banglish, English বা Russian-এ Alisha Nur-কে মেসেজ লেখো..."
              className="flex-1 bg-[#040714] border border-indigo-400/30 focus:border-cyan-400 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-400 outline-none resize-none max-h-32"
            />
            <button
              onClick={() => sendMessage()}
              disabled={sending || (!input.trim() && !attachedImage)}
              className="p-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white disabled:opacity-40 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
