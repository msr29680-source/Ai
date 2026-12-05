import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import { fetchEmbedding, findConnectedMemories } from '../lib/memorySearch';
import {
  AlishaMood,
  AlishaMoodState,
  CallRecord,
  ChatMode,
  ChatThread,
  LearningProgress,
  MemoryCategory,
  MemoryItem,
  NavTab,
  NovaLanguage,
  ResearchReport,
  StudioModel,
  UserProfile,
  UserProject,
} from '../types';

interface NovaContextValue {
  user: User | null;
  authReady: boolean;
  profileReady: boolean;
  profile: UserProfile | null;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  memories: MemoryItem[];
  chats: ChatThread[];
  calls: CallRecord[];
  projects: UserProject[];
  studioModels: StudioModel[];
  learningProgress: LearningProgress[];
  researchReports: ResearchReport[];
  pendingChatPrompt: string | null;
  setPendingChatPrompt: (prompt: string | null) => void;
  pendingResearchQuery: string | null;
  setPendingResearchQuery: (q: string | null) => void;
  selectedAircraftShortcut: string | null;
  setSelectedAircraftShortcut: (id: string | null) => void;
  alishaMood: AlishaMoodState;
  updateAlishaMood: (mood: AlishaMood, angerDelta?: number, reason?: string) => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfileSection: (
    section: 'companion' | 'proactive' | 'avatar',
    patch: Partial<UserProfile>
  ) => Promise<void>;
  addMemory: (input: {
    category: MemoryCategory;
    title: string;
    content: string;
    tags: string[];
    importance: number;
    approved?: boolean;
  }) => Promise<string>;
  updateMemory: (
    memoryId: string,
    patch: {
      category: MemoryCategory;
      title: string;
      content: string;
      tags: string[];
      importance: number;
      approved: boolean;
    }
  ) => Promise<void>;
  deleteMemory: (memoryId: string) => Promise<void>;
  createChatThread: (title: string, mode: ChatMode, language: NovaLanguage) => Promise<string>;
  deleteChatThread: (chatId: string) => Promise<void>;
  saveCallRecord: (record: Omit<CallRecord, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  createProject: (input: Omit<UserProject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateProject: (
    projectId: string,
    patch: Pick<UserProject, 'title' | 'description' | 'category' | 'status' | 'progress' | 'nextStep' | 'tasks'>
  ) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  saveStudioModel: (
    model: Omit<StudioModel, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<string>;
  deleteStudioModel: (modelId: string) => Promise<void>;
  saveLearningProgress: (
    topicId: string,
    data: Omit<LearningProgress, 'id' | 'ownerId' | 'updatedAt'>
  ) => Promise<void>;
  saveResearchReport: (
    report: Omit<ResearchReport, 'id' | 'ownerId' | 'createdAt'>
  ) => Promise<string>;
  deleteResearchReport: (reportId: string) => Promise<void>;
  deleteAllUserData: () => Promise<void>;
}

const NovaContext = createContext<NovaContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function NovaProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('home');

  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [projects, setProjects] = useState<UserProject[]>([]);
  const [studioModels, setStudioModels] = useState<StudioModel[]>([]);
  const [learningProgress, setLearningProgress] = useState<LearningProgress[]>([]);
  const [researchReports, setResearchReports] = useState<ResearchReport[]>([]);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [pendingResearchQuery, setPendingResearchQuery] = useState<string | null>(null);
  const [selectedAircraftShortcut, setSelectedAircraftShortcut] = useState<string | null>(null);
  const [alishaMood, setAlishaMood] = useState<AlishaMoodState>({
    mood: 'warm',
    angerLevel: 0,
    reason: '',
    updatedAt: Date.now(),
  });

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setProfileReady(false);
        setMemories([]);
        setChats([]);
        setCalls([]);
        setProjects([]);
        setStudioModels([]);
        setLearningProgress([]);
        setResearchReports([]);
        setAlishaMood({ mood: 'warm', angerLevel: 0, reason: '', updatedAt: Date.now() });
        return;
      }

      const uid = firebaseUser.uid;
      try {
        const savedMoodRaw = localStorage.getItem(`alisha_mood_${uid}`);
        if (savedMoodRaw) {
          const parsed = JSON.parse(savedMoodRaw) as AlishaMoodState;
          if (parsed && typeof parsed.angerLevel === 'number') {
            setAlishaMood(parsed);
          }
        }
      } catch {
        // Ignore storage errors
      }

      const userDocRef = doc(db, 'users', uid);
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists()) {
          const defaultProfile: UserProfile = {
            uid,
            displayName: 'Raf-Rafin Islam',
            email: (firebaseUser.email || 'user@nova.ai').slice(0, 200),
            preferredLanguage: 'Bangla',
            companionTone: 'affectionate',
            voiceSpeed: 0.94,
            voiceName: 'Leda',
            proactiveEnabled: true,
            proactiveMorning: true,
            proactiveEvening: true,
            proactiveProjects: true,
            proactiveStudy: true,
            avatarTheme: 'Obsidian Violet',
            avatarOutfit: 'Tailored Blazer',
            avatarBackground: 'Deep Observatory',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userDocRef, defaultProfile);
          setProfile(defaultProfile);
        } else {
          const existingData = snap.data() as UserProfile;
          const voiceKey = `alisha_voice_v3_${uid}`;
          let voiceUpgraded = false;
          try {
            voiceUpgraded = localStorage.getItem(voiceKey) === '1';
          } catch {
            voiceUpgraded = false;
          }
          const needsNameUpgrade =
            !existingData.displayName ||
            existingData.displayName === 'Explorer' ||
            existingData.displayName === 'Friend';
          const needsVoiceFix = !voiceUpgraded;
          if (needsNameUpgrade || needsVoiceFix) {
            const patch: Partial<UserProfile> = {};
            if (needsNameUpgrade) patch.displayName = 'Raf-Rafin Islam';
            if (needsVoiceFix) {
              patch.voiceSpeed = 0.94;
              patch.voiceName = 'Leda';
            }
            await updateDoc(userDocRef, {
              ...patch,
              updatedAt: serverTimestamp(),
            });
            try {
              localStorage.setItem(voiceKey, '1');
            } catch {
              // Ignore storage errors
            }
            setProfile({ ...existingData, ...patch });
          } else {
            setProfile(existingData);
          }
        }
        setProfileReady(true);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    });
    return unsub;
  }, []);

  // Attach live listeners only when authenticated & profile document exists
  useEffect(() => {
    if (!authReady || !user || !profileReady) return;
    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) setProfile(snap.data() as UserProfile);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubMemories = onSnapshot(
      query(collection(db, `users/${uid}/memories`), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemoryItem, 'id'>) }));
        setMemories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/memories`)
    );

    const unsubChats = onSnapshot(
      query(collection(db, `users/${uid}/chats`), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }));
        setChats(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/chats`)
    );

    const unsubCalls = onSnapshot(
      query(collection(db, `users/${uid}/calls`), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CallRecord, 'id'>) }));
        setCalls(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/calls`)
    );

    const unsubProjects = onSnapshot(
      query(collection(db, `users/${uid}/projects`), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProject, 'id'>) }));
        setProjects(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/projects`)
    );

    const unsubModels = onSnapshot(
      query(collection(db, `users/${uid}/studioModels`), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudioModel, 'id'>) }));
        setStudioModels(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/studioModels`)
    );

    const unsubLearning = onSnapshot(
      query(collection(db, `users/${uid}/learningProgress`), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LearningProgress, 'id'>) }));
        setLearningProgress(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/learningProgress`)
    );

    const unsubReports = onSnapshot(
      query(collection(db, `users/${uid}/researchReports`), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResearchReport, 'id'>) }));
        setResearchReports(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/researchReports`)
    );

    return () => {
      unsubProfile();
      unsubMemories();
      unsubChats();
      unsubCalls();
      unsubProjects();
      unsubModels();
      unsubLearning();
      unsubReports();
    };
  }, [authReady, user, profileReady]);

  const signIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const updateAlishaMood = useCallback(
    (mood: AlishaMood, angerDelta = 0, reason = '') => {
      setAlishaMood((prev) => {
        let nextAnger = Math.max(0, Math.min(100, prev.angerLevel + angerDelta));
        if ((mood === 'happy' || mood === 'affectionate' || mood === 'warm') && angerDelta <= 0) {
          nextAnger = Math.max(0, prev.angerLevel + (angerDelta === 0 ? -15 : angerDelta));
        }
        if ((mood === 'pouty' || mood === 'upset') && nextAnger < 35) {
          nextAnger = 45;
        }
        const next: AlishaMoodState = {
          mood: nextAnger >= 55 ? 'upset' : nextAnger >= 25 ? 'pouty' : mood,
          angerLevel: nextAnger,
          reason: reason || (nextAnger === 0 ? '' : prev.reason),
          updatedAt: Date.now(),
        };
        if (user) {
          try {
            localStorage.setItem(`alisha_mood_${user.uid}`, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
        }
        return next;
      });
    },
    [user]
  );

  const updateProfileSection = useCallback(
    async (section: 'companion' | 'proactive' | 'avatar', patch: Partial<UserProfile>) => {
      if (!user || !profile) return;
      const uid = user.uid;
      const ref = doc(db, 'users', uid);
      try {
        if (section === 'companion') {
          await updateDoc(ref, {
            displayName: (patch.displayName ?? profile.displayName).slice(0, 120),
            preferredLanguage: patch.preferredLanguage ?? profile.preferredLanguage,
            companionTone: patch.companionTone ?? profile.companionTone,
            voiceSpeed: Math.max(0.5, Math.min(2.0, Number(patch.voiceSpeed ?? profile.voiceSpeed))),
            voiceName: (patch.voiceName ?? profile.voiceName).slice(0, 40),
            updatedAt: serverTimestamp(),
          });
        } else if (section === 'proactive') {
          await updateDoc(ref, {
            proactiveEnabled: patch.proactiveEnabled ?? profile.proactiveEnabled,
            proactiveMorning: patch.proactiveMorning ?? profile.proactiveMorning,
            proactiveEvening: patch.proactiveEvening ?? profile.proactiveEvening,
            proactiveProjects: patch.proactiveProjects ?? profile.proactiveProjects,
            proactiveStudy: patch.proactiveStudy ?? profile.proactiveStudy,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            avatarTheme: (patch.avatarTheme ?? profile.avatarTheme).slice(0, 40),
            avatarOutfit: (patch.avatarOutfit ?? profile.avatarOutfit).slice(0, 40),
            avatarBackground: (patch.avatarBackground ?? profile.avatarBackground).slice(0, 40),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [user, profile]
  );

  const addMemory = useCallback(
    async (input: {
      category: MemoryCategory;
      title: string;
      content: string;
      tags: string[];
      importance: number;
      approved?: boolean;
    }) => {
      if (!user) throw new Error('Authentication required');
      const uid = user.uid;
      const id = makeId('mem');
      let embedding: number[] = [];
      try {
        embedding = await fetchEmbedding(`${input.category}: ${input.title}. ${input.content}`);
      } catch {
        embedding = [];
      }
      const connectedMemoryIds = findConnectedMemories(embedding, memories).slice(0, 10);
      const cleanTags = input.tags.map((t) => String(t).trim().slice(0, 50)).filter(Boolean).slice(0, 10);
      const path = `users/${uid}/memories/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          category: input.category,
          title: input.title.trim().slice(0, 160),
          content: input.content.trim().slice(0, 2000),
          tags: cleanTags,
          embedding: embedding.slice(0, 768),
          connectedMemoryIds,
          importance: Math.max(1, Math.min(5, Math.round(input.importance || 3))),
          approved: input.approved ?? true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, memories]
  );

  const updateMemory = useCallback(
    async (
      memoryId: string,
      patch: {
        category: MemoryCategory;
        title: string;
        content: string;
        tags: string[];
        importance: number;
        approved: boolean;
      }
    ) => {
      if (!user) return;
      const uid = user.uid;
      let embedding: number[] = [];
      try {
        embedding = await fetchEmbedding(`${patch.category}: ${patch.title}. ${patch.content}`);
      } catch {
        embedding = [];
      }
      const connectedMemoryIds = findConnectedMemories(embedding, memories, memoryId).slice(0, 10);
      const path = `users/${uid}/memories/${memoryId}`;
      try {
        await updateDoc(doc(db, path), {
          category: patch.category,
          title: patch.title.trim().slice(0, 160),
          content: patch.content.trim().slice(0, 2000),
          tags: patch.tags.map((t) => String(t).trim().slice(0, 50)).filter(Boolean).slice(0, 10),
          embedding: embedding.slice(0, 768),
          connectedMemoryIds,
          importance: Math.max(1, Math.min(5, Math.round(patch.importance))),
          approved: patch.approved,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, memories]
  );

  const deleteMemory = useCallback(
    async (memoryId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/memories/${memoryId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const createChatThread = useCallback(
    async (title: string, mode: ChatMode, language: NovaLanguage) => {
      if (!user) throw new Error('Authentication required');
      const uid = user.uid;
      const id = makeId('chat');
      const path = `users/${uid}/chats/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          title: title.trim().slice(0, 160) || 'New Conversation',
          mode,
          language,
          lastMessagePreview: '',
          messageCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deleteChatThread = useCallback(
    async (chatId: string) => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/chats/${chatId}`;
      try {
        const msgsSnap = await getDocs(
          query(collection(db, `${path}/messages`), where('ownerId', '==', uid), limit(100))
        );
        for (const d of msgsSnap.docs) {
          await deleteDoc(d.ref);
        }
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveCallRecord = useCallback(
    async (record: Omit<CallRecord, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!user) return;
      const uid = user.uid;
      const id = makeId('call');
      const path = `users/${uid}/calls/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          callType: record.callType,
          durationSeconds: Math.max(0, Math.min(86400, Math.round(record.durationSeconds))),
          language: record.language.slice(0, 20),
          transcriptSummary: record.transcriptSummary.slice(0, 2000),
          transcriptLines: record.transcriptLines.map((l) => l.slice(0, 300)).slice(0, 50),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const createProject = useCallback(
    async (input: Omit<UserProject, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (!user) throw new Error('Authentication required');
      const uid = user.uid;
      const id = makeId('proj');
      const path = `users/${uid}/projects/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          title: input.title.trim().slice(0, 160),
          description: input.description.trim().slice(0, 2000),
          category: input.category,
          status: input.status,
          progress: Math.max(0, Math.min(100, Math.round(input.progress))),
          nextStep: input.nextStep.trim().slice(0, 400),
          tasks: input.tasks.slice(0, 30),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const updateProject = useCallback(
    async (
      projectId: string,
      patch: Pick<UserProject, 'title' | 'description' | 'category' | 'status' | 'progress' | 'nextStep' | 'tasks'>
    ) => {
      if (!user) return;
      const path = `users/${user.uid}/projects/${projectId}`;
      try {
        await updateDoc(doc(db, path), {
          title: patch.title.trim().slice(0, 160),
          description: patch.description.trim().slice(0, 2000),
          category: patch.category,
          status: patch.status,
          progress: Math.max(0, Math.min(100, Math.round(patch.progress))),
          nextStep: patch.nextStep.trim().slice(0, 400),
          tasks: patch.tasks.slice(0, 30),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/projects/${projectId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveStudioModel = useCallback(
    async (model: Omit<StudioModel, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) throw new Error('Authentication required');
      const uid = user.uid;
      const id = existingId || makeId('model');
      const path = `users/${uid}/studioModels/${id}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, path), {
            name: model.name.trim().slice(0, 160),
            category: model.category,
            isTemplate: model.isTemplate,
            description: model.description.trim().slice(0, 1000),
            components: model.components.slice(0, 60),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, path), {
            ownerId: uid,
            name: model.name.trim().slice(0, 160),
            category: model.category,
            isTemplate: model.isTemplate,
            description: model.description.trim().slice(0, 1000),
            components: model.components.slice(0, 60),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return id;
      } catch (err) {
        handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deleteStudioModel = useCallback(
    async (modelId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/studioModels/${modelId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveLearningProgress = useCallback(
    async (topicId: string, data: Omit<LearningProgress, 'id' | 'ownerId' | 'updatedAt'>) => {
      if (!user) return;
      const uid = user.uid;
      const safeId = topicId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const path = `users/${uid}/learningProgress/${safeId}`;
      try {
        const ref = doc(db, path);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            level: data.level,
            completedLessons: data.completedLessons.slice(0, 30),
            quizScore: Math.max(0, Math.min(100, Math.round(data.quizScore))),
            notes: data.notes.slice(0, 4000),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            domain: data.domain,
            subject: data.subject.slice(0, 120),
            level: data.level,
            completedLessons: data.completedLessons.slice(0, 30),
            quizScore: Math.max(0, Math.min(100, Math.round(data.quizScore))),
            notes: data.notes.slice(0, 4000),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const saveResearchReport = useCallback(
    async (report: Omit<ResearchReport, 'id' | 'ownerId' | 'createdAt'>) => {
      if (!user) throw new Error('Authentication required');
      const uid = user.uid;
      const id = makeId('res');
      const path = `users/${uid}/researchReports/${id}`;
      try {
        await setDoc(doc(db, path), {
          ownerId: uid,
          query: report.query.slice(0, 300),
          summary: report.summary.slice(0, 6000),
          keyFacts: report.keyFacts.map((f) => f.slice(0, 300)).slice(0, 15),
          uncertainties: report.uncertainties.map((u) => u.slice(0, 300)).slice(0, 10),
          sources: report.sources.slice(0, 15),
          createdAt: serverTimestamp(),
        });
        return id;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deleteResearchReport = useCallback(
    async (reportId: string) => {
      if (!user) return;
      const path = `users/${user.uid}/researchReports/${reportId}`;
      try {
        await deleteDoc(doc(db, path));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const deleteAllUserData = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    const subcollections = [
      'memories',
      'calls',
      'projects',
      'studioModels',
      'learningProgress',
      'researchReports',
    ];
    try {
      for (const sub of subcollections) {
        const snap = await getDocs(
          query(collection(db, `users/${uid}/${sub}`), where('ownerId', '==', uid), limit(100))
        );
        for (const d of snap.docs) {
          await deleteDoc(d.ref);
        }
      }
      const chatsSnap = await getDocs(
        query(collection(db, `users/${uid}/chats`), where('ownerId', '==', uid), limit(50))
      );
      for (const chatDoc of chatsSnap.docs) {
        const msgsSnap = await getDocs(
          query(collection(db, `users/${uid}/chats/${chatDoc.id}/messages`), where('ownerId', '==', uid), limit(100))
        );
        for (const msg of msgsSnap.docs) {
          await deleteDoc(msg.ref);
        }
        await deleteDoc(chatDoc.ref);
      }
      await deleteDoc(doc(db, 'users', uid));
      await signOutUser();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  }, [user]);

  return (
    <NovaContext.Provider
      value={{
        user,
        authReady,
        profileReady,
        profile,
        activeTab,
        setActiveTab,
        memories,
        chats,
        calls,
        projects,
        studioModels,
        learningProgress,
        researchReports,
        pendingChatPrompt,
        setPendingChatPrompt,
        pendingResearchQuery,
        setPendingResearchQuery,
        selectedAircraftShortcut,
        setSelectedAircraftShortcut,
        alishaMood,
        updateAlishaMood,
        signIn,
        signOut,
        updateProfileSection,
        addMemory,
        updateMemory,
        deleteMemory,
        createChatThread,
        deleteChatThread,
        saveCallRecord,
        createProject,
        updateProject,
        deleteProject,
        saveStudioModel,
        deleteStudioModel,
        saveLearningProgress,
        saveResearchReport,
        deleteResearchReport,
        deleteAllUserData,
      }}
    >
      {children}
    </NovaContext.Provider>
  );
}

export function useNova() {
  const ctx = useContext(NovaContext);
  if (!ctx) throw new Error('useNova must be used within NovaProvider');
  return ctx;
}
