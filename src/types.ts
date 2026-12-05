export type NavTab =
  | 'home'
  | 'chat'
  | 'voice'
  | 'video'
  | 'memory'
  | 'knowledge'
  | 'studio'
  | 'research'
  | 'projects'
  | 'settings';

export type NovaLanguage = 'Bangla' | 'English' | 'Banglish' | 'Russian';
export type CompanionTone = 'warm' | 'professional' | 'playful' | 'affectionate';
export type ChatMode = 'companion' | 'assistant' | 'science' | 'aviation' | 'engineering';

export type AlishaMood =
  | 'happy'
  | 'warm'
  | 'affectionate'
  | 'caring'
  | 'curious'
  | 'pouty'
  | 'upset'
  | 'analytical'
  | 'calm';

export interface AlishaMoodState {
  mood: AlishaMood;
  angerLevel: number; // 0 (calm/happy) .. 100 (deeply pouty/upset)
  reason: string;
  updatedAt: number;
}

export const MEMORY_CATEGORIES = [
  'Personal profile',
  'Education',
  'Daily routine',
  'Interests',
  'Personal projects',
  'Technology',
  'Science',
  'Military aviation knowledge',
  'Engineering knowledge',
  'Conversation preferences',
  'Important discussions',
  'Learning progress',
  'Goals and plans',
  'AI relationship preferences',
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: NovaLanguage;
  companionTone: CompanionTone;
  voiceSpeed: number;
  voiceName: string;
  proactiveEnabled: boolean;
  proactiveMorning: boolean;
  proactiveEvening: boolean;
  proactiveProjects: boolean;
  proactiveStudy: boolean;
  avatarTheme: string;
  avatarOutfit: string;
  avatarBackground: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemoryItem {
  id: string;
  ownerId: string;
  category: MemoryCategory;
  title: string;
  content: string;
  tags: string[];
  embedding: number[];
  connectedMemoryIds: string[];
  importance: number;
  approved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatThread {
  id: string;
  ownerId: string;
  title: string;
  mode: ChatMode;
  language: NovaLanguage;
  lastMessagePreview: string;
  messageCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  chatId: string;
  role: 'user' | 'assistant';
  content: string;
  emotion: string;
  referencedMemoryIds: string[];
  createdAt?: unknown;
}

export interface CallRecord {
  id: string;
  ownerId: string;
  callType: 'voice' | 'video';
  durationSeconds: number;
  language: string;
  transcriptSummary: string;
  transcriptLines: string[];
  createdAt?: unknown;
}

export interface ProjectTask {
  id: string;
  title: string;
  done: boolean;
}

export interface UserProject {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: 'Engineering' | 'Study' | 'Software' | 'Research' | 'Personal';
  status: 'active' | 'paused' | 'completed';
  progress: number;
  nextStep: string;
  tasks: ProjectTask[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StudioCategory = 'aircraft' | 'mechanical' | 'fictional_display' | 'general';

export type StudioMaterialId =
  | 'titanium'
  | 'carbon'
  | 'anodized_blue'
  | 'brushed_alu'
  | 'copper'
  | 'glass'
  | 'matte_slate'
  | 'violet_alloy';

export type StudioShapeId =
  | 'fuselage'
  | 'wing'
  | 'tailfin'
  | 'turbine'
  | 'gear'
  | 'cylinder'
  | 'box'
  | 'cone'
  | 'torus'
  | 'sphere'
  | 'capsule'
  | 'housing';

export interface StudioComponent {
  id: string;
  name: string;
  shape: StudioShapeId;
  category: StudioCategory;
  material: StudioMaterialId;
  color: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  dimensions: string;
  description: string;
  compatibility: string;
  visible: boolean;
  groupId?: string;
}

export interface StudioModel {
  id: string;
  ownerId: string;
  name: string;
  category: StudioCategory;
  isTemplate: boolean;
  description: string;
  components: StudioComponent[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LearningProgress {
  id: string;
  ownerId: string;
  domain: 'science' | 'aviation';
  subject: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  completedLessons: string[];
  quizScore: number;
  notes: string;
  updatedAt?: unknown;
}

export interface ResearchReport {
  id: string;
  ownerId: string;
  query: string;
  summary: string;
  keyFacts: string[];
  uncertainties: string[];
  sources: Array<{ title: string; uri: string }>;
  createdAt?: unknown;
}
