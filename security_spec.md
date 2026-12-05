# Security Specification — NOVA AI 2.0

## 1. Data Invariants
1. **User Profile Isolation (PII Protection)**: `/users/{userId}` holds user email and personal preferences. Only the authenticated, email-verified user whose `request.auth.uid == userId` may read, create, update, or delete their profile. Blanket listing of `/users` is forbidden.
2. **Subcollection Ownership & Parent Binding**: Every subcollection under `/users/{userId}/...` (`memories`, `chats`, `calls`, `projects`, `studioModels`, `learningProgress`, `researchReports`) requires `request.auth.uid == userId`, `request.auth.token.email_verified == true`, `data.ownerId == request.auth.uid`, and parent document existence (`exists(/databases/$(database)/documents/users/$(userId))`).
3. **Chat Message Integrity**: `/users/{userId}/chats/{chatId}/messages/{messageId}` requires parent `/users/{userId}/chats/{chatId}` to exist and `data.chatId == chatId` and `data.ownerId == request.auth.uid`.
4. **Immutable Ownership & Creation Timestamps**: `ownerId`, `uid`, `chatId`, and `createdAt` cannot be modified after creation. `createdAt == request.time` on creation and `updatedAt == request.time` on updates.
5. **Terminal State Locking**: Once a `UserProject` transitions to `status == 'completed'`, subsequent updates are blocked by rules.
6. **Bounded Payloads & Type Safety**: Every string field enforces `.size()` limits, every array enforces `.size() <= MAX` and first-element type validation when non-empty, and all document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Unauthenticated `get` on `/users/user_abc`.
2. **Cross-User Profile Read**: User `user_b` attempting `get` on `/users/user_a`.
3. **Users Collection Scrape**: Any user attempting `list` on `/users`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` creating `/users/user_a`.
5. **Shadow Field Injection ("Ghost Field")**: Creating a memory with an extra unallowed key `{ ..., isAdmin: true }`.
6. **Owner Spoofing**: Creating a memory under `/users/user_a/memories/mem1` while signed in as `user_a` with `ownerId: "user_b"`.
7. **ID Poisoning**: Creating `/users/user_a/projects/bad$id..123` with invalid characters or `> 128` length.
8. **Unbounded Array / Denial of Wallet**: Creating a memory with `tags` containing 25 strings (`> 10` limit) or `embedding` with `> 768` elements.
9. **Array Element Type Poisoning**: Creating a memory with `tags: [12345]` (number instead of string).
10. **Client-Spoofed Timestamp**: Creating a chat thread with `createdAt` set to a past ISO timestamp instead of `request.time`.
11. **Terminal State Bypass**: Updating a `UserProject` whose `resource.data.status == 'completed'` back to `'active'`.
12. **Orphaned Message Write**: Creating a message in `/users/user_a/chats/nonexistent_chat/messages/msg1` without an existing parent chat document.
