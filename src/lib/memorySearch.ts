import { MemoryItem } from '../types';

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 0;
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export async function fetchEmbedding(text: string): Promise<number[]> {
  const res = await fetch('/api/embed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Embedding failed' }));
    throw new Error(err.error || 'Embedding failed');
  }
  const data = await res.json();
  return Array.isArray(data.embedding) ? data.embedding : [];
}

export function rankMemoriesSemantic(
  memories: MemoryItem[],
  queryText: string,
  queryEmbedding: number[],
  topK = 6
): Array<{ memory: MemoryItem; score: number }> {
  const qLower = queryText.toLowerCase();
  const qWords = qLower.split(/\s+/).filter((w) => w.length > 2);

  const scored = memories
    .filter((m) => m.approved)
    .map((m) => {
      const vecScore =
        queryEmbedding.length > 0 && m.embedding?.length > 0
          ? cosineSimilarity(queryEmbedding, m.embedding)
          : 0;
      const haystack = `${m.title} ${m.content} ${m.category} ${(m.tags || []).join(' ')}`.toLowerCase();
      let lexicalHits = 0;
      for (const word of qWords) {
        if (haystack.includes(word)) lexicalHits += 1;
      }
      const lexicalScore = qWords.length > 0 ? lexicalHits / qWords.length : 0;
      const importanceBonus = (m.importance || 3) * 0.02;
      const score = vecScore * 0.72 + lexicalScore * 0.28 + importanceBonus;
      return { memory: m, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, topK);
}

export function findConnectedMemories(
  candidateEmbedding: number[],
  existing: MemoryItem[],
  excludeId?: string
): string[] {
  if (!candidateEmbedding.length || !existing.length) return [];
  return existing
    .filter((m) => m.id !== excludeId && m.embedding?.length > 0)
    .map((m) => ({ id: m.id, sim: cosineSimilarity(candidateEmbedding, m.embedding) }))
    .filter((x) => x.sim > 0.62)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 5)
    .map((x) => x.id);
}
