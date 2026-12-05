import React, { useState } from 'react';
import { Edit3, Link2, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { fetchEmbedding, rankMemoriesSemantic } from '../lib/memorySearch';
import { MEMORY_CATEGORIES, MemoryCategory, MemoryItem } from '../types';

const SENSITIVE_PATTERN = /\b(password|passcode|otp|pin\s*code|cvv|credit\s*card|bank\s*account|secret\s*key)\b/i;

export function MemoryCenter() {
  const { memories, addMemory, updateMemory, deleteMemory } = useNova();

  const [selectedCategory, setSelectedCategory] = useState<'All' | MemoryCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [semanticResults, setSemanticResults] = useState<Array<{ memory: MemoryItem; score: number }> | null>(null);
  const [searching, setSearching] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<MemoryCategory>('Personal profile');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [importance, setImportance] = useState(3);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSemanticResults(null);
      return;
    }
    setSearching(true);
    setError(null);
    try {
      let vec: number[] = [];
      try {
        vec = await fetchEmbedding(q);
      } catch {
        vec = [];
      }
      const ranked = rankMemoriesSemantic(memories, q, vec, 20);
      setSemanticResults(ranked);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic search failed');
    } finally {
      setSearching(false);
    }
  };

  const openAdd = () => {
    setEditingId(null);
    setCategory('Personal profile');
    setTitle('');
    setContent('');
    setTagsText('');
    setImportance(3);
    setError(null);
    setShowForm(true);
  };

  const openEdit = (m: MemoryItem) => {
    setEditingId(m.id);
    setCategory(m.category);
    setTitle(m.title);
    setContent(m.content);
    setTagsText((m.tags || []).join(', '));
    setImportance(m.importance || 3);
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Title and memory detail are required.');
      return;
    }
    if (SENSITIVE_PATTERN.test(title) || SENSITIVE_PATTERN.test(content)) {
      setError('For your privacy, passwords, OTPs, PINs, and financial credentials cannot be saved to memory.');
      return;
    }

    setSaving(true);
    setError(null);
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    try {
      if (editingId) {
        await updateMemory(editingId, {
          category,
          title,
          content,
          tags,
          importance,
          approved: true,
        });
      } else {
        await addMemory({
          category,
          title,
          content,
          tags,
          importance,
          approved: true,
        });
      }
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save memory');
    } finally {
      setSaving(false);
    }
  };

  const displayList: Array<{ memory: MemoryItem; score?: number }> = semanticResults
    ? semanticResults.filter((r) => selectedCategory === 'All' || r.memory.category === selectedCategory)
    : memories
        .filter((m) => selectedCategory === 'All' || m.category === selectedCategory)
        .map((memory) => ({ memory }));

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-8 pt-2 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Long-Term Semantic Memory</h1>
          <p className="text-sm text-slate-400 mt-1">
            Vector-embedded personal memories across 14 categories. You approve, edit, or delete every item.
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-sm font-semibold text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Memory</span>
        </button>
      </div>

      {/* Semantic Search Bar & Privacy Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <form onSubmit={runSemanticSearch} className="lg:col-span-8 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setSemanticResults(null);
              }}
              placeholder="Semantic search by meaning (e.g. 'jet propulsion study goals' or 'my morning routine')..."
              className="w-full bg-[#0B1122] border border-white/10 focus:border-violet-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-sm font-medium text-white shrink-0 cursor-pointer"
          >
            {searching ? 'Searching...' : 'Semantic Search'}
          </button>
          {semanticResults && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSemanticResults(null);
              }}
              className="px-3 py-2.5 rounded-xl border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>

        <div className="lg:col-span-4 flex items-center gap-2 text-xs text-slate-400 bg-[#0B1122] border border-white/10 rounded-xl px-3.5 py-2.5">
          <ShieldAlert className="w-4 h-4 text-blue-400 shrink-0" />
          <span>Passwords, OTPs, and financial credentials are never stored.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 14 Categories Filter */}
        <aside className="lg:col-span-3 nova-panel rounded-2xl p-4 space-y-1 max-h-[600px] overflow-y-auto">
          <button
            onClick={() => setSelectedCategory('All')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-violet-600/25 text-white border border-violet-500/30'
                : 'text-slate-300 hover:bg-white/[0.04]'
            }`}
          >
            <span>All Categories</span>
            <span className="font-mono tabular-nums text-slate-400">{memories.length}</span>
          </button>

          {MEMORY_CATEGORIES.map((cat) => {
            const count = memories.filter((m) => m.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors text-left cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-violet-600/25 text-white border border-violet-500/30 font-medium'
                    : 'text-slate-300 hover:bg-white/[0.04]'
                }`}
              >
                <span className="truncate pr-2">{cat}</span>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">{count}</span>
              </button>
            );
          })}
        </aside>

        {/* Memories Grid */}
        <section className="lg:col-span-9 space-y-4">
          {displayList.length === 0 ? (
            <div className="bg-[#0B1122] border border-dashed border-white/10 rounded-2xl p-12 text-center space-y-3">
              <div className="text-base font-medium text-white">No memories in this view</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Add a memory manually or approve memory suggestions during your conversations with NOVA.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayList.map(({ memory, score }) => (
                <article
                  key={memory.id}
                  className="nova-panel-cyan rounded-2xl p-5 flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs text-violet-300">
                          {memory.category} · Importance {memory.importance}/5
                          {typeof score === 'number' && ` · Match ${(score * 100).toFixed(0)}%`}
                        </div>
                        <h3 className="text-base font-semibold text-white mt-0.5">{memory.title}</h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEdit(memory)}
                          title="Edit memory"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteMemory(memory.id)}
                          title="Delete memory"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-300 leading-relaxed">{memory.content}</p>
                  </div>

                  <div className="pt-2 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="truncate">
                      {memory.tags?.length > 0 ? memory.tags.join(' · ') : 'No tags'}
                    </div>
                    {memory.connectedMemoryIds?.length > 0 && (
                      <div className="inline-flex items-center gap-1 text-blue-300 shrink-0">
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{memory.connectedMemoryIds.length} linked</span>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Memory Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-[#0B1122] border border-white/15 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {editingId ? 'Edit Memory' : 'Add Long-Term Memory'}
              </h2>
              <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                  className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
                >
                  {MEMORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Importance (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={importance}
                  onChange={(e) => setImportance(Number(e.target.value))}
                  className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-xs text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Studying Supersonic Propulsion"
                className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Memory Content</label>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write clear context NOVA should remember across sessions..."
                className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Tags (comma separated)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="aerospace, propulsion, study"
                className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
              >
                {saving ? 'Embedding & Saving...' : 'Save Memory'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
