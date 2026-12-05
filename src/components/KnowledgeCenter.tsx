import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Compass, GraduationCap, Plane, Save } from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { AIRCRAFT_CATALOG, AVIATION_TOPICS, SCIENCE_SUBJECTS } from '../data/knowledgeCatalog';

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface LessonResponse {
  lessonTitle: string;
  explanation: string;
  keyEquationsOrSpecs?: string[];
  quiz: QuizQuestion[];
}

export function KnowledgeCenter({
  onLaunchStudioPreset,
}: {
  onLaunchStudioPreset: (presetId: 'delta_fighter' | 'twin_jet') => void;
}) {
  const {
    profile,
    learningProgress,
    saveLearningProgress,
    selectedAircraftShortcut,
    setSelectedAircraftShortcut,
  } = useNova();
  const [domain, setDomain] = useState<'aviation' | 'science'>('aviation');
  const [selectedAircraftId, setSelectedAircraftId] = useState(AIRCRAFT_CATALOG[2].id);
  const [compareId, setCompareId] = useState(AIRCRAFT_CATALOG[6].id);
  const [selectedTopic, setSelectedTopic] = useState(AVIATION_TOPICS[0]);
  const [selectedScience, setSelectedScience] = useState(SCIENCE_SUBJECTS[0]);
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [customQuestion, setCustomQuestion] = useState('');

  const [lesson, setLesson] = useState<LessonResponse | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (selectedAircraftShortcut) {
      setDomain('aviation');
      setSelectedAircraftId(selectedAircraftShortcut);
      setSelectedAircraftShortcut(null);
    }
  }, [selectedAircraftShortcut, setSelectedAircraftShortcut]);

  const aircraft = AIRCRAFT_CATALOG.find((a) => a.id === selectedAircraftId) || AIRCRAFT_CATALOG[0];
  const compareAircraft = AIRCRAFT_CATALOG.find((a) => a.id === compareId) || AIRCRAFT_CATALOG[1];

  const activeSubject = domain === 'aviation' ? selectedTopic : selectedScience;
  const topicDocId = `${domain}_${activeSubject.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
  const existingProgress = learningProgress.find((p) => p.id === topicDocId);

  const generateLesson = async (topicOverride?: string) => {
    const topicToUse = topicOverride || activeSubject;
    setLoadingLesson(true);
    setError(null);
    setAnswers({});
    try {
      const res = await fetch('/api/knowledge/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain,
          topic: topicToUse,
          level,
          language: profile?.preferredLanguage || 'English',
          question: customQuestion.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load lesson');
      setLesson(data);
      if (existingProgress?.notes) {
        setNotes(existingProgress.notes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate lesson');
    } finally {
      setLoadingLesson(false);
    }
  };

  const handleSaveStudy = async () => {
    const quizList = lesson?.quiz || [];
    let correct = 0;
    quizList.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) correct += 1;
    });
    const score = quizList.length > 0 ? Math.round((correct / quizList.length) * 100) : existingProgress?.quizScore || 0;
    const completed = Array.from(
      new Set([...(existingProgress?.completedLessons || []), lesson?.lessonTitle || activeSubject])
    ).slice(0, 30);

    await saveLearningProgress(topicDocId, {
      domain,
      subject: activeSubject,
      level,
      completedLessons: completed,
      quizScore: score,
      notes,
    });
    setSavedNotice('Progress and study notes saved.');
    window.setTimeout(() => setSavedNotice(null), 3000);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-8 pt-2 space-y-6">
      {/* Domain Hero Header */}
      <div className="relative rounded-2xl overflow-hidden nova-panel-cyan">
        <img
          src={
            domain === 'aviation'
              ? '/src/assets/images/aviation_hangar_hero_1796478990078.jpg'
              : '/src/assets/images/science_observatory_hero_1796478990078.jpg'
          }
          alt={domain === 'aviation' ? 'Aerospace Hangar' : 'Science Observatory'}
          referrerPolicy="no-referrer"
          className="w-full h-52 sm:h-64 object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#060913] via-[#060913]/65 to-transparent flex flex-col justify-end p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs text-blue-300 font-medium mb-1">
                {domain === 'aviation'
                  ? 'Military Aviation Knowledge Center · Publicly Documented Specifications'
                  : 'Science & Engineering Education Center · 10 Core Disciplines'}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-white">
                {domain === 'aviation' ? 'Aerospace & Fighter Systems Library' : 'Interactive Science & STEM Academy'}
              </h1>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#060913]/90 border border-white/15 rounded-xl">
              <button
                onClick={() => {
                  setDomain('aviation');
                  setLesson(null);
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  domain === 'aviation' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Plane className="w-3.5 h-3.5" />
                <span>Military Aviation</span>
              </button>
              <button
                onClick={() => {
                  setDomain('science');
                  setLesson(null);
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  domain === 'science' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Science &amp; STEM</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Aviation Aircraft Specifications & Comparison */}
      {domain === 'aviation' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 nova-panel rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">Documented Aircraft Catalog</h2>
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {AIRCRAFT_CATALOG.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSelectedAircraftId(item.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                    selectedAircraftId === item.id
                      ? 'bg-violet-600/25 border-violet-400/45 text-white'
                      : 'bg-white/[0.02] border-white/5 text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{item.name}</span>
                    <span className="font-mono text-sky-300">M {item.maxMach}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {item.generation} · {item.origin}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 nova-panel-cyan rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-violet-300">
                  {aircraft.generation} · First Flight {aircraft.firstFlight}
                </div>
                <h2 className="text-2xl font-bold text-white mt-0.5">{aircraft.name}</h2>
                <div className="text-xs text-slate-400 mt-0.5">{aircraft.role}</div>
              </div>

              <button
                onClick={() => onLaunchStudioPreset(aircraft.studioPresetId)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white cursor-pointer"
              >
                <span>Inspect 3D Educational Model</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{aircraft.summary}</p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400 mb-1">Propulsion</div>
                <div className="text-white font-medium">{aircraft.propulsion}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400 mb-1">Wing &amp; Airframe</div>
                <div className="text-white font-medium">{aircraft.wingDesign}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div className="text-slate-400 mb-1">Avionics &amp; Sensors</div>
                <div className="text-white font-medium">{aircraft.avionicsHighlight}</div>
              </div>
            </div>

            {/* Side-by-side Spec Comparison */}
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">Aircraft Comparison Matrix</div>
                <select
                  value={compareId}
                  onChange={(e) => setCompareId(e.target.value)}
                  className="bg-[#060913] border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white"
                >
                  {AIRCRAFT_CATALOG.map((a) => (
                    <option key={a.id} value={a.id}>Compare with: {a.name}</option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 pr-4">Parameter</th>
                      <th className="py-2 pr-4 text-white">{aircraft.name}</th>
                      <th className="py-2 text-blue-300">{compareAircraft.name}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-300">
                    <tr>
                      <td className="py-2 pr-4 text-slate-400">Max Speed</td>
                      <td className="py-2 pr-4 font-mono tabular-nums">Mach {aircraft.maxMach}</td>
                      <td className="py-2 font-mono tabular-nums">Mach {compareAircraft.maxMach}</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 text-slate-400">Combat Radius</td>
                      <td className="py-2 pr-4 font-mono tabular-nums">{aircraft.combatRadiusKm} km</td>
                      <td className="py-2 font-mono tabular-nums">{compareAircraft.combatRadiusKm} km</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 text-slate-400">Service Ceiling</td>
                      <td className="py-2 pr-4 font-mono tabular-nums">{aircraft.serviceCeilingM.toLocaleString()} m</td>
                      <td className="py-2 font-mono tabular-nums">{compareAircraft.serviceCeilingM.toLocaleString()} m</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Interactive Learning Curriculum + AI Tutor + Quiz + Saved Notes */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 nova-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              {domain === 'aviation' ? 'Aviation Engineering Curriculum' : 'Science & Engineering Subjects'}
            </h2>
            <Compass className="w-4 h-4 text-violet-300" />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#060913] rounded-lg border border-white/10">
            {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setLevel(lvl)}
                className={`flex-1 py-1.5 text-xs rounded-md capitalize cursor-pointer ${
                  level === lvl ? 'bg-violet-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {(domain === 'aviation' ? AVIATION_TOPICS : SCIENCE_SUBJECTS).map((item) => {
              const isSelected = activeSubject === item;
              const id = `${domain}_${item.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
              const prog = learningProgress.find((p) => p.id === id);
              return (
                <button
                  key={item}
                  onClick={() => {
                    if (domain === 'aviation') setSelectedTopic(item);
                    else setSelectedScience(item);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-600/20 border border-blue-500/40 text-white font-medium'
                      : 'text-slate-300 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <span className="truncate pr-2">{item}</span>
                  {prog && (
                    <span className="font-mono tabular-nums text-[11px] text-emerald-300 shrink-0">
                      {prog.quizScore}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-8 nova-panel-cyan rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-blue-300 capitalize">
                {domain} · {level} Level
              </div>
              <h2 className="text-xl font-bold text-white">{activeSubject}</h2>
            </div>

            <button
              onClick={() => generateLesson()}
              disabled={loadingLesson}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>{loadingLesson ? 'Preparing Lesson...' : 'Generate Step-by-Step Lesson & Quiz'}</span>
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder={`Ask NOVA a specific question about ${activeSubject} (optional)...`}
              className="flex-1 bg-[#060913] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 outline-none"
            />
          </div>

          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {lesson ? (
            <div className="space-y-6">
              <div className="p-5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <h3 className="text-base font-semibold text-white">{lesson.lessonTitle}</h3>
                <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {lesson.explanation}
                </div>
                {lesson.keyEquationsOrSpecs && lesson.keyEquationsOrSpecs.length > 0 && (
                  <div className="pt-3 border-t border-white/10 space-y-1.5">
                    <div className="text-xs font-semibold text-blue-300">Key Equations &amp; Reference Principles</div>
                    <ul className="space-y-1 text-xs font-mono text-slate-300">
                      {lesson.keyEquationsOrSpecs.map((eq, i) => (
                        <li key={i}>· {eq}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {lesson.quiz && lesson.quiz.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-white">Interactive Knowledge Check</h3>
                  {lesson.quiz.map((q, qIdx) => {
                    const picked = answers[qIdx];
                    return (
                      <div key={qIdx} className="p-4 rounded-xl bg-white/[0.02] border border-white/10 space-y-2.5">
                        <div className="text-sm font-medium text-white">
                          {qIdx + 1}. {q.question}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isPicked = picked === oIdx;
                            const isCorrect = q.correctIndex === oIdx;
                            let style = 'bg-[#060913] border-white/10 text-slate-300 hover:bg-white/[0.05]';
                            if (picked !== undefined) {
                              if (isCorrect) style = 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200';
                              else if (isPicked) style = 'bg-rose-500/20 border-rose-500/50 text-rose-200';
                            }
                            return (
                              <button
                                key={oIdx}
                                onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                className={`text-left px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${style}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && (
                          <div className="text-xs text-slate-300 pt-1">
                            {picked === q.correctIndex ? 'Correct: ' : 'Explanation: '}
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="py-10 text-center border border-dashed border-white/10 rounded-xl text-xs text-slate-400">
              Select a level and click &ldquo;Generate Step-by-Step Lesson &amp; Quiz&rdquo; to study {activeSubject} with NOVA.
            </div>
          )}

          {/* Saved Notes */}
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-white">Personal Study Notes</label>
              <button
                onClick={handleSaveStudy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-blue-400" />
                <span>Save Progress &amp; Notes</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={`Write your notes for ${activeSubject}...`}
              className="w-full bg-[#060913] border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-500 outline-none resize-none"
            />
            {savedNotice && (
              <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{savedNotice}</span>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
