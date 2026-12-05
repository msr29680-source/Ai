/**
 * Firestore Security Rules Specification & Verification Cases (Dirty Dozen)
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    path: '/users/user_a',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User Profile Read',
    path: '/users/user_a',
    operation: 'get',
    auth: { uid: 'user_b', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Users Collection Scrape',
    path: '/users',
    operation: 'list',
    auth: { uid: 'user_a', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Write',
    path: '/users/user_a',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: false },
    payload: { uid: 'user_a', displayName: 'Test', email: 'a@test.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection (Ghost Field)',
    path: '/users/user_a/memories/mem_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', category: 'Interests', title: 'Space', content: 'Likes rockets', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Owner Spoofing',
    path: '/users/user_a/memories/mem_2',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b', category: 'Interests', title: 'Spoof', content: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning',
    path: '/users/user_a/projects/bad$id..123',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Bad ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unbounded Array Size',
    path: '/users/user_a/memories/mem_3',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: {
      ownerId: 'user_a',
      tags: Array.from({ length: 25 }, (_, i) => `tag_${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Array Element Type Poisoning',
    path: '/users/user_a/memories/mem_4',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', tags: [12345] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client-Spoofed Timestamp',
    path: '/users/user_a/chats/chat_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal State Bypass',
    path: '/users/user_a/projects/proj_done',
    operation: 'update',
    auth: { uid: 'user_a', email_verified: true },
    payload: { status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned Message Write',
    path: '/users/user_a/chats/nonexistent_chat/messages/msg_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', chatId: 'nonexistent_chat', role: 'user', content: 'Hi' },
    expected: 'PERMISSION_DENIED',
  },
];
