import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Group,
  Layers,
  Move,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Maximize2,
  Trash2,
  Undo2,
  Ungroup,
  Wand2,
} from 'lucide-react';
import { useNova } from '../context/NovaContext';
import {
  MODULAR_PART_LIBRARY,
  ModularPartTemplate,
  STUDIO_MATERIALS,
  STUDIO_PRESETS,
  StudioAssemblyPreset,
} from '../data/studioTemplates';
import { StudioCategory, StudioComponent, StudioMaterialId, StudioShapeId } from '../types';
import { CameraPreset, GizmoMode, StudioViewport, StudioViewportHandle } from './StudioViewport';

function makeCompId() {
  return `comp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function buildPresetComponents(preset: StudioAssemblyPreset): StudioComponent[] {
  return preset.components.map((c) => ({ ...c, id: makeCompId() }));
}

export function Studio3DView({
  initialPresetId,
}: {
  initialPresetId?: 'delta_fighter' | 'twin_jet' | null;
}) {
  const { studioModels, saveStudioModel, deleteStudioModel } = useNova();
  const viewportRef = useRef<StudioViewportHandle | null>(null);

  const defaultPreset =
    STUDIO_PRESETS.find((p) => p.id === (initialPresetId || 'delta_fighter')) || STUDIO_PRESETS[0];

  const [modelName, setModelName] = useState(defaultPreset.name);
  const [modelCategory, setModelCategory] = useState<StudioCategory>(defaultPreset.category);
  const [modelDescription, setModelDescription] = useState(defaultPreset.description);
  const [activeModelId, setActiveModelId] = useState<string | undefined>(undefined);

  const [components, setComponents] = useState<StudioComponent[]>(() =>
    buildPresetComponents(defaultPreset)
  );
  const [history, setHistory] = useState<StudioComponent[][]>([]);
  const [redoStack, setRedoStack] = useState<StudioComponent[][]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [multiSelectedIds, setMultiSelectedIds] = useState<string[]>([]);
  const [leftTab, setLeftTab] = useState<'parts' | 'presets' | 'saved'>('parts');
  const [catFilter, setCatFilter] = useState<'all' | StudioCategory>('all');
  const [mobilePane, setMobilePane] = useState<'viewport' | 'library' | 'properties'>('viewport');

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('perspective');
  const [cameraPresetVersion, setCameraPresetVersion] = useState(0);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [explodeFactor, setExplodeFactor] = useState(0);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialPresetId) {
      const preset = STUDIO_PRESETS.find((p) => p.id === initialPresetId);
      if (preset) {
        loadPreset(preset);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPresetId]);

  const commitComponents = (next: StudioComponent[]) => {
    setHistory((prev) => [...prev.slice(-24), components]);
    setRedoStack([]);
    setComponents(next);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, components]);
    setHistory((h) => h.slice(0, -1));
    setComponents(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, components]);
    setRedoStack((r) => r.slice(0, -1));
    setComponents(next);
  };

  const loadPreset = (preset: StudioAssemblyPreset) => {
    const nextComps = buildPresetComponents(preset);
    commitComponents(nextComps);
    setModelName(preset.name);
    setModelCategory(preset.category);
    setModelDescription(preset.description);
    setActiveModelId(undefined);
    setSelectedId(nextComps[0]?.id || null);
    setExplodeFactor(0);
  };

  const addPartFromTemplate = (tpl: ModularPartTemplate) => {
    const idx = components.length % 5;
    const newComp: StudioComponent = {
      id: makeCompId(),
      name: tpl.name,
      shape: tpl.shape,
      category: tpl.category,
      material: tpl.material,
      color: tpl.color,
      position: [(idx - 2) * 0.45, 0.85, 0],
      rotation: [0, 0, 0],
      scale: [...tpl.defaultScale],
      dimensions: tpl.dimensions,
      description: tpl.description,
      compatibility: tpl.compatibility,
      visible: true,
    };
    commitComponents([...components, newComp]);
    setSelectedId(newComp.id);
    setMobilePane('viewport');
  };

  const handleDropPart = (partId: string) => {
    const tpl = MODULAR_PART_LIBRARY.find((p) => p.id === partId);
    if (tpl) addPartFromTemplate(tpl);
  };

  const selectedComp = components.find((c) => c.id === selectedId) || null;

  const updateSelected = (patch: Partial<StudioComponent>, recordHistory = true) => {
    if (!selectedId) return;
    const next = components.map((c) => (c.id === selectedId ? { ...c, ...patch } : c));
    if (recordHistory) commitComponents(next);
    else setComponents(next);
  };

  const duplicateSelected = () => {
    if (!selectedComp) return;
    const copy: StudioComponent = {
      ...selectedComp,
      id: makeCompId(),
      name: `${selectedComp.name} Copy`,
      position: [
        Number((selectedComp.position[0] + 0.35).toFixed(2)),
        selectedComp.position[1],
        Number((selectedComp.position[2] + 0.35).toFixed(2)),
      ],
    };
    commitComponents([...components, copy]);
    setSelectedId(copy.id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    const next = components.filter((c) => c.id !== selectedId);
    commitComponents(next);
    setSelectedId(next[0]?.id || null);
  };

  const groupMultiSelected = () => {
    const ids = multiSelectedIds.length >= 2 ? multiSelectedIds : components.map((c) => c.id);
    if (ids.length < 2) return;
    const gid = `grp_${Date.now().toString(36)}`;
    commitComponents(components.map((c) => (ids.includes(c.id) ? { ...c, groupId: gid } : c)));
    setStatusMsg(`Grouped ${ids.length} components.`);
  };

  const ungroupSelected = () => {
    if (!selectedComp?.groupId) return;
    const gid = selectedComp.groupId;
    commitComponents(components.map((c) => (c.groupId === gid ? { ...c, groupId: undefined } : c)));
    setStatusMsg('Ungrouped components.');
  };

  const handleSaveCloud = async (asTemplate: boolean) => {
    setErrorMsg(null);
    try {
      const id = await saveStudioModel(
        {
          name: modelName.trim() || 'Untitled Assembly',
          category: modelCategory,
          isTemplate: asTemplate,
          description: modelDescription || 'Custom NOVA 3D engineering model',
          components,
        },
        asTemplate ? undefined : activeModelId
      );
      if (!asTemplate) setActiveModelId(id);
      setStatusMsg(asTemplate ? 'Saved to Custom Template Collection.' : 'Project saved to cloud.');
      window.setTimeout(() => setStatusMsg(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const exportConfigJSON = () => {
    const payload = {
      name: modelName,
      category: modelCategory,
      description: modelDescription,
      exportedAt: new Date().toISOString(),
      components,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${modelName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAiBuild = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = aiPrompt.trim();
    if (!prompt || aiLoading) return;
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/studio/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, currentCategory: modelCategory }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI generation failed');
      const generated: StudioComponent[] = (data.components || []).map(
        (c: {
          name?: string;
          shape?: StudioShapeId;
          material?: StudioMaterialId;
          color?: string;
          position?: number[];
          rotation?: number[];
          scale?: number[];
          dimensions?: string;
          description?: string;
        }) => ({
          id: makeCompId(),
          name: c.name || 'AI Component',
          shape: (c.shape || 'box') as StudioShapeId,
          category: modelCategory,
          material: (c.material || 'titanium') as StudioMaterialId,
          color: c.color || '#64748b',
          position: [
            Number(c.position?.[0] ?? 0),
            Number(c.position?.[1] ?? 0.8),
            Number(c.position?.[2] ?? 0),
          ],
          rotation: [
            Number(c.rotation?.[0] ?? 0),
            Number(c.rotation?.[1] ?? 0),
            Number(c.rotation?.[2] ?? 0),
          ],
          scale: [
            Math.max(0.1, Number(c.scale?.[0] ?? 1)),
            Math.max(0.1, Number(c.scale?.[1] ?? 1)),
            Math.max(0.1, Number(c.scale?.[2] ?? 1)),
          ],
          dimensions: c.dimensions || 'Modular CAD unit',
          description: c.description || 'NOVA generated engineering element',
          compatibility: 'Universal modular mount',
          visible: true,
        })
      );
      if (generated.length > 0) {
        commitComponents(generated);
        setModelName(data.assemblyName || prompt.slice(0, 60));
        setModelDescription(data.summary || '');
        setActiveModelId(undefined);
        setSelectedId(generated[0].id);
        setAiPrompt('');
        setStatusMsg('NOVA built your 3D assembly.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate 3D assembly');
    } finally {
      setAiLoading(false);
    }
  };

  const safeSlug = modelName.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'nova_model';
  const filteredParts = MODULAR_PART_LIBRARY.filter(
    (p) => catFilter === 'all' || p.category === catFilter
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#040715] border-t border-indigo-400/20 text-slate-100 overflow-hidden">
      {/* Mobile Pane Switcher */}
      <div className="lg:hidden flex items-center gap-1 p-2 bg-[#0B1122] border-b border-white/10">
        {(['library', 'viewport', 'properties'] as const).map((pane) => (
          <button
            key={pane}
            onClick={() => setMobilePane(pane)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-medium capitalize ${
              mobilePane === pane ? 'bg-violet-600 text-white' : 'text-slate-400'
            }`}
          >
            {pane}
          </button>
        ))}
      </div>

      {/* Main 3-Column CAD Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT PANEL: Template Library, Categories, Saved Models */}
        <aside
          className={`${
            mobilePane === 'library' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-76 shrink-0 flex-col bg-[#0B1122] border-r border-white/10 overflow-hidden`}
        >
          {/* AI CAD Prompt */}
          <form onSubmit={handleAiBuild} className="p-3 border-b border-white/10 space-y-2">
            <div className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5" />
              <span>NOVA 3D Architect</span>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Twin-turbine drone..."
                className="flex-1 bg-[#060913] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none"
              />
              <button
                type="submit"
                disabled={aiLoading || !aiPrompt.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white disabled:opacity-50 cursor-pointer shrink-0"
              >
                {aiLoading ? '...' : 'Build'}
              </button>
            </div>
          </form>

          <div className="flex border-b border-white/10 text-xs">
            {[
              { id: 'parts', label: 'Parts' },
              { id: 'presets', label: 'Assemblies' },
              { id: 'saved', label: `Saved (${studioModels.length})` },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setLeftTab(t.id as 'parts' | 'presets' | 'saved')}
                className={`flex-1 py-2 font-medium cursor-pointer border-b-2 transition-colors ${
                  leftTab === t.id
                    ? 'border-violet-500 text-white bg-white/[0.03]'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {leftTab === 'parts' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="p-2.5 border-b border-white/10 flex flex-wrap gap-1">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'aircraft', label: 'Aircraft' },
                  { id: 'mechanical', label: 'Mech' },
                  { id: 'fictional_display', label: 'Sci-Fi' },
                  { id: 'general', label: 'General' },
                ].map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCatFilter(c.id as 'all' | StudioCategory)}
                    className={`px-2 py-1 rounded text-[11px] cursor-pointer ${
                      catFilter === c.id ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <div className="text-[11px] text-slate-400">Drag onto viewport or click + to add</div>
                {filteredParts.map((part) => (
                  <div
                    key={part.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/nova-part-id', part.id)}
                    className="p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 space-y-1 cursor-grab"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{part.name}</span>
                      <button
                        onClick={() => addPartFromTemplate(part)}
                        title="Add component"
                        className="p-1 rounded bg-violet-600/30 hover:bg-violet-600 text-violet-200 hover:text-white cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[11px] text-blue-300 font-mono">{part.dimensions}</div>
                    <p className="text-[11px] text-slate-400 leading-snug">{part.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {leftTab === 'presets' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => loadPreset(preset)}
                  className="w-full text-left p-3.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.07] border border-white/10 space-y-1 cursor-pointer"
                >
                  <div className="text-xs font-semibold text-white">{preset.name}</div>
                  <div className="text-[11px] text-violet-300 capitalize">
                    {preset.category.replace('_', ' ')} · {preset.components.length} parts
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{preset.description}</p>
                </button>
              ))}
            </div>
          )}

          {leftTab === 'saved' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {studioModels.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">
                  No saved models yet. Click Save in the bottom bar.
                </div>
              ) : (
                studioModels.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => {
                      commitComponents(m.components);
                      setModelName(m.name);
                      setModelCategory(m.category);
                      setModelDescription(m.description);
                      setActiveModelId(m.id);
                      setSelectedId(m.components[0]?.id || null);
                    }}
                    className="p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{m.name}</span>
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          deleteStudioModel(m.id);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-[11px] text-blue-300 flex items-center gap-1.5">
                      <FolderOpen className="w-3 h-3" />
                      <span>
                        {m.isTemplate ? 'Custom Template' : 'Saved Project'} · {m.components.length} parts
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>

        {/* CENTER: Interactive 3D CAD Viewport */}
        <main
          className={`${
            mobilePane === 'viewport' ? 'flex' : 'hidden'
          } lg:flex flex-1 flex-col min-w-0 min-h-0 relative`}
        >
          {/* Top Viewport Controls Bar */}
          <div className="bg-[#0B1122] border-b border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                className="bg-transparent border-b border-transparent focus:border-violet-500 text-sm font-semibold text-white outline-none truncate max-w-[220px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Camera Views */}
              <div className="flex items-center gap-0.5 bg-[#060913] p-0.5 rounded-lg border border-white/10">
                {(['perspective', 'front', 'side', 'top'] as CameraPreset[]).map((view) => (
                  <button
                    key={view}
                    onClick={() => {
                      setCameraPreset(view);
                      setCameraPresetVersion((v) => v + 1);
                    }}
                    className={`px-2 py-1 rounded text-[11px] capitalize cursor-pointer ${
                      cameraPreset === view ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>

              {/* Transform Gizmo Mode */}
              <div className="flex items-center gap-0.5 bg-[#060913] p-0.5 rounded-lg border border-white/10">
                <button
                  onClick={() => setGizmoMode('translate')}
                  title="Move (Translate)"
                  className={`px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                    gizmoMode === 'translate' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Move className="w-3 h-3" />
                  <span>Move</span>
                </button>
                <button
                  onClick={() => setGizmoMode('rotate')}
                  title="Rotate"
                  className={`px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                    gizmoMode === 'rotate' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <RotateCw className="w-3 h-3" />
                  <span>Rotate</span>
                </button>
                <button
                  onClick={() => setGizmoMode('scale')}
                  title="Scale"
                  className={`px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                    gizmoMode === 'scale' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Scale</span>
                </button>
              </div>

              {/* Exploded View Slider */}
              <div className="flex items-center gap-2 bg-[#060913] px-2.5 py-1 rounded-lg border border-white/10 text-[11px] text-slate-300">
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span>Explode</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={explodeFactor}
                  onChange={(e) => setExplodeFactor(Number(e.target.value))}
                  className="w-16 accent-violet-500"
                />
                <span className="font-mono tabular-nums w-8">{Math.round(explodeFactor * 100)}%</span>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">
            <StudioViewport
              ref={viewportRef}
              components={components}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                if (id) {
                  setMultiSelectedIds((prev) => (prev.includes(id) ? prev : [...prev.slice(-3), id]));
                }
              }}
              onTransformChange={(id, patch) => {
                setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
              }}
              cameraPreset={cameraPreset}
              cameraPresetVersion={cameraPresetVersion}
              gizmoMode={gizmoMode}
              explodeFactor={explodeFactor}
              onDropPart={handleDropPart}
            />

            {(statusMsg || errorMsg) && (
              <div
                className={`absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg text-xs border ${
                  errorMsg
                    ? 'bg-rose-950/90 border-rose-500/40 text-rose-200'
                    : 'bg-[#0B1122]/90 border-blue-500/40 text-blue-200'
                }`}
              >
                {errorMsg || statusMsg}
              </div>
            )}
          </div>
        </main>

        {/* RIGHT PANEL: Object Properties */}
        <aside
          className={`${
            mobilePane === 'properties' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-76 shrink-0 flex-col bg-[#0B1122] border-l border-white/10 overflow-y-auto p-4 space-y-4`}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="text-xs font-semibold text-white">Component Properties</span>
            {selectedComp && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => updateSelected({ visible: !selectedComp.visible })}
                  title={selectedComp.visible ? 'Hide' : 'Show'}
                  className="p-1.5 rounded hover:bg-white/5 text-slate-300 cursor-pointer"
                >
                  {selectedComp.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={duplicateSelected}
                  title="Duplicate"
                  className="p-1.5 rounded hover:bg-white/5 text-slate-300 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={deleteSelected}
                  title="Delete component"
                  className="p-1.5 rounded hover:bg-rose-500/10 text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {!selectedComp ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              Click a 3D component in the viewport or hierarchy below to inspect and edit its properties.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Component Name</label>
                <input
                  type="text"
                  value={selectedComp.name}
                  onChange={(e) => updateSelected({ name: e.target.value }, false)}
                  className="w-full bg-[#060913] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Dimensions</label>
                  <input
                    type="text"
                    value={selectedComp.dimensions}
                    onChange={(e) => updateSelected({ dimensions: e.target.value }, false)}
                    className="w-full bg-[#060913] border border-white/10 rounded-lg px-2 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Material</label>
                  <select
                    value={selectedComp.material}
                    onChange={(e) => updateSelected({ material: e.target.value as StudioMaterialId })}
                    className="w-full bg-[#060913] border border-white/10 rounded-lg px-2 py-1.5 text-white"
                  >
                    {STUDIO_MATERIALS.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1.5">Surface Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={selectedComp.color}
                    onChange={(e) => updateSelected({ color: e.target.value }, false)}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent border-0"
                  />
                  {['#475569', '#1e293b', '#2563eb', '#7c3aed', '#d97706', '#cbd5e1', '#93c5fd'].map(
                    (hex) => (
                      <button
                        key={hex}
                        onClick={() => updateSelected({ color: hex })}
                        className="w-5 h-5 rounded-full border border-white/20 cursor-pointer"
                        style={{ backgroundColor: hex }}
                      />
                    )
                  )}
                </div>
              </div>

              {/* Numeric Position */}
              <div>
                <label className="block text-slate-400 mb-1">Position (X / Y / Z m)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2].map((axis) => (
                    <input
                      key={axis}
                      type="number"
                      step="0.05"
                      value={selectedComp.position[axis]}
                      onChange={(e) => {
                        const nextPos: [number, number, number] = [...selectedComp.position];
                        nextPos[axis] = Number(e.target.value);
                        updateSelected({ position: nextPos }, false);
                      }}
                      className="bg-[#060913] border border-white/10 rounded px-2 py-1 text-white font-mono tabular-nums"
                    />
                  ))}
                </div>
              </div>

              {/* Numeric Rotation */}
              <div>
                <label className="block text-slate-400 mb-1">Rotation (X / Y / Z deg)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2].map((axis) => (
                    <input
                      key={axis}
                      type="number"
                      step="5"
                      value={Math.round((selectedComp.rotation[axis] * 180) / Math.PI)}
                      onChange={(e) => {
                        const nextRot: [number, number, number] = [...selectedComp.rotation];
                        nextRot[axis] = (Number(e.target.value) * Math.PI) / 180;
                        updateSelected({ rotation: nextRot }, false);
                      }}
                      className="bg-[#060913] border border-white/10 rounded px-2 py-1 text-white font-mono tabular-nums"
                    />
                  ))}
                </div>
              </div>

              {/* Numeric Scale */}
              <div>
                <label className="block text-slate-400 mb-1">Scale (X / Y / Z)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2].map((axis) => (
                    <input
                      key={axis}
                      type="number"
                      step="0.05"
                      min="0.1"
                      value={selectedComp.scale[axis]}
                      onChange={(e) => {
                        const nextScale: [number, number, number] = [...selectedComp.scale];
                        nextScale[axis] = Math.max(0.1, Number(e.target.value));
                        updateSelected({ scale: nextScale }, false);
                      }}
                      className="bg-[#060913] border border-white/10 rounded px-2 py-1 text-white font-mono tabular-nums"
                    />
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-1.5 text-[11px] text-slate-400">
                <div>
                  <span className="text-slate-300 font-medium">Notes: </span>
                  {selectedComp.description}
                </div>
                <div>
                  <span className="text-slate-300 font-medium">Compatibility: </span>
                  {selectedComp.compatibility}
                </div>
                {selectedComp.groupId && (
                  <div className="text-violet-300">Group ID: {selectedComp.groupId}</div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* BOTTOM BAR: Hierarchy + Undo/Redo + Group + Save + Export */}
      <footer className="bg-[#0B1122] border-t border-white/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Component Hierarchy Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full lg:max-w-[46%] pb-0.5">
          <span className="text-[11px] text-slate-400 shrink-0 mr-1">Hierarchy:</span>
          {components.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                selectedId === c.id
                  ? 'bg-violet-600/30 border-violet-500 text-white font-medium'
                  : 'bg-[#060913] border-white/10 text-slate-300 hover:text-white'
              } ${!c.visible ? 'opacity-45' : ''}`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Actions & Multi-Format Exporter */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={groupMultiSelected}
            title="Group components"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 cursor-pointer"
          >
            <Group className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={ungroupSelected}
            disabled={!selectedComp?.groupId}
            title="Ungroup selected"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 disabled:opacity-35 cursor-pointer"
          >
            <Ungroup className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => loadPreset(defaultPreset)}
            title="Reset to default"
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => handleSaveCloud(false)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
          <button
            onClick={() => handleSaveCloud(true)}
            className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-slate-200 cursor-pointer"
          >
            Save Template
          </button>

          <div className="flex items-center gap-1 pl-1 border-l border-white/10">
            <Download className="w-3.5 h-3.5 text-blue-400 mr-0.5" />
            <button
              onClick={() => viewportRef.current?.exportGLB(safeSlug)}
              className="px-2 py-1 rounded bg-[#060913] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
            >
              GLB
            </button>
            <button
              onClick={() => viewportRef.current?.exportGLTF(safeSlug)}
              className="px-2 py-1 rounded bg-[#060913] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
            >
              glTF
            </button>
            <button
              onClick={() => viewportRef.current?.exportOBJ(safeSlug)}
              className="px-2 py-1 rounded bg-[#060913] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
            >
              OBJ
            </button>
            <button
              onClick={() => viewportRef.current?.exportSTL(safeSlug)}
              className="px-2 py-1 rounded bg-[#060913] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
            >
              STL
            </button>
            <button
              onClick={() => viewportRef.current?.exportPNG(safeSlug)}
              className="px-2 py-1 rounded bg-[#060913] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
            >
              PNG
            </button>
            <button
              onClick={exportConfigJSON}
              className="px-2 py-1 rounded bg-[#060913] hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-200 cursor-pointer"
            >
              JSON
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
