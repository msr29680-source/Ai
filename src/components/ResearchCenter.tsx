import React, { useEffect, useState } from 'react';
import { Bookmark, ExternalLink, Globe, Search, Trash2 } from 'lucide-react';
import { useNova } from '../context/NovaContext';

interface LiveResearchResult {
  query: string;
  reportMarkdown: string;
  sources: Array<{ title: string; uri: string }>;
}

export function ResearchCenter() {
  const {
    profile,
    researchReports,
    saveResearchReport,
    deleteResearchReport,
    pendingResearchQuery,
    setPendingResearchQuery,
  } = useNova();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LiveResearchResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const executeResearch = async (qText: string) => {
    const q = qText.trim();
    if (!q || loading) return;
    setQuery(q);
    setLoading(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          language: profile?.preferredLanguage || 'English',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Web research failed');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete research');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pendingResearchQuery) {
      const q = pendingResearchQuery;
      setPendingResearchQuery(null);
      executeResearch(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingResearchQuery]);

  const runResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeResearch(query);
  };

  const handleSave = async () => {
    if (!result) return;
    await saveResearchReport({
      query: result.query,
      summary: result.reportMarkdown.slice(0, 5800),
      keyFacts: [],
      uncertainties: [],
      sources: result.sources.slice(0, 12),
    });
    setSavedNotice(true);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-8 pt-2 grid grid-cols-1 lg:grid-cols-12 gap-5">
      <section className="lg:col-span-8 space-y-5">
        <div className="nova-panel-cyan rounded-2xl p-6 space-y-4">
          <div>
            <div className="text-xs text-blue-300 font-medium">
              Live Web Grounding · Multi-Source Verification
            </div>
            <h1 className="text-2xl font-bold text-white mt-1">NOVA Web Research Engine</h1>
            <p className="text-sm text-slate-400 mt-1">
              Compares live web sources, cites references, and separates verified facts from assumptions or uncertainties.
            </p>
          </div>

          <form onSubmit={runResearch} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask NOVA to verify a scientific claim, aerospace spec, or current topic..."
                className="w-full bg-[#060913] border border-white/10 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-sm font-semibold text-white disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <Globe className="w-4 h-4" />
              <span>{loading ? 'Researching...' : 'Verify & Synthesize'}</span>
            </button>
          </form>

          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </div>
          )}
        </div>

        {result && (
          <div className="nova-panel rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              <h2 className="text-lg font-semibold text-white">{result.query}</h2>
              <button
                onClick={handleSave}
                disabled={savedNotice}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-violet-300" />
                <span>{savedNotice ? 'Saved to Archive' : 'Save Report'}</span>
              </button>
            </div>

            <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
              {result.reportMarkdown}
            </div>

            {result.sources.length > 0 && (
              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="text-xs font-semibold text-slate-300">
                  Verified Web Citations ({result.sources.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {result.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 text-xs text-blue-300 transition-colors"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Saved Research Archive */}
      <aside className="lg:col-span-4 nova-panel rounded-2xl p-6 space-y-4 h-fit">
        <h2 className="text-base font-semibold text-white">Saved Research Archive</h2>
        {researchReports.length === 0 ? (
          <div className="text-xs text-slate-500 py-8 text-center border border-dashed border-white/10 rounded-xl">
            No saved research reports yet.
          </div>
        ) : (
          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {researchReports.map((rep) => (
              <div
                key={rep.id}
                onClick={() =>
                  setResult({
                    query: rep.query,
                    reportMarkdown: rep.summary,
                    sources: rep.sources || [],
                  })
                }
                className="p-3.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 cursor-pointer space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-white line-clamp-2">{rep.query}</div>
                  <button
                    onClick={(ev) => {
                      ev.stopPropagation();
                      deleteResearchReport(rep.id);
                    }}
                    title="Delete report"
                    className="p-1 text-slate-400 hover:text-rose-400 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-blue-300">
                  {rep.sources?.length || 0} cited sources
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
