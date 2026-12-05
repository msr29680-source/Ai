import React, { useState } from 'react';
import { CheckSquare, Lock, Plus, Square, Trash2, X } from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { ProjectTask, UserProject } from '../types';

export function ProjectsWorkspace() {
  const { projects, createProject, updateProject, deleteProject } = useNova();
  const [filter, setFilter] = useState<'all' | 'active' | 'paused' | 'completed'>('all');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<UserProject['category']>('Engineering');
  const [nextStep, setNextStep] = useState('');
  const [tasksInput, setTasksInput] = useState('');
  const [newTaskInputs, setNewTaskInputs] = useState<Record<string, string>>({});

  const filtered = projects.filter((p) => filter === 'all' || p.status === filter);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const tasks: ProjectTask[] = tasksInput
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20)
      .map((t, i) => ({ id: `t_${Date.now()}_${i}`, title: t, done: false }));

    await createProject({
      title: title.trim(),
      description: description.trim(),
      category,
      status: 'active',
      progress: 0,
      nextStep: nextStep.trim() || tasks[0]?.title || 'Outline milestones',
      tasks,
    });
    setTitle('');
    setDescription('');
    setNextStep('');
    setTasksInput('');
    setShowCreate(false);
  };

  const toggleTask = async (proj: UserProject, taskId: string) => {
    if (proj.status === 'completed') return;
    const updatedTasks = proj.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done } : t));
    const doneCount = updatedTasks.filter((t) => t.done).length;
    const progress = updatedTasks.length > 0 ? Math.round((doneCount / updatedTasks.length) * 100) : proj.progress;
    const nextUnfinished = updatedTasks.find((t) => !t.done)?.title || proj.nextStep;

    await updateProject(proj.id, {
      title: proj.title,
      description: proj.description,
      category: proj.category,
      status: proj.status,
      progress,
      nextStep: nextUnfinished,
      tasks: updatedTasks,
    });
  };

  const addTaskToProject = async (proj: UserProject) => {
    if (proj.status === 'completed') return;
    const text = (newTaskInputs[proj.id] || '').trim();
    if (!text) return;
    const updatedTasks = [...proj.tasks, { id: `t_${Date.now()}`, title: text, done: false }].slice(0, 30);
    const doneCount = updatedTasks.filter((t) => t.done).length;
    const progress = Math.round((doneCount / updatedTasks.length) * 100);

    await updateProject(proj.id, {
      title: proj.title,
      description: proj.description,
      category: proj.category,
      status: proj.status,
      progress,
      nextStep: proj.nextStep || text,
      tasks: updatedTasks,
    });
    setNewTaskInputs((prev) => ({ ...prev, [proj.id]: '' }));
  };

  const changeStatus = async (proj: UserProject, status: UserProject['status']) => {
    if (proj.status === 'completed') return;
    await updateProject(proj.id, {
      title: proj.title,
      description: proj.description,
      category: proj.category,
      status,
      progress: status === 'completed' ? 100 : proj.progress,
      nextStep: status === 'completed' ? 'Completed' : proj.nextStep,
      tasks: proj.tasks,
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-8 pt-2 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Projects &amp; Task Continuity</h1>
          <p className="text-sm text-slate-400 mt-1">
            NOVA tracks active progress and unfinished steps so you can pick up effortlessly across sessions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B1122] border border-white/10 rounded-xl">
            {(['all', 'active', 'paused', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs capitalize cursor-pointer transition-colors ${
                  filter === tab ? 'bg-violet-600 text-white font-medium' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#0B1122] border border-dashed border-white/10 rounded-2xl p-12 text-center space-y-3">
          <div className="text-base font-medium text-white">No projects match this filter</div>
          <p className="text-xs text-slate-400">
            Create an engineering, study, software, or research project to track milestones with NOVA.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((proj) => {
            const isLocked = proj.status === 'completed';
            return (
              <article
                key={proj.id}
                className="nova-panel-cyan rounded-2xl p-6 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-violet-300">
                        {proj.category} · {proj.status}
                      </div>
                      <h2 className="text-lg font-semibold text-white mt-0.5">{proj.title}</h2>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-mono tabular-nums text-blue-300 font-semibold">
                        {proj.progress}%
                      </span>
                      <button
                        onClick={() => deleteProject(proj.id)}
                        title="Delete project"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {proj.description && (
                    <p className="text-xs text-slate-300 leading-relaxed">{proj.description}</p>
                  )}

                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-500 to-blue-500 rounded-full transition-all"
                      style={{ width: `${proj.progress}%` }}
                    />
                  </div>

                  {/* Checklist Tasks */}
                  <div className="space-y-1.5 pt-1">
                    {proj.tasks.map((task) => (
                      <button
                        key={task.id}
                        disabled={isLocked}
                        onClick={() => toggleTask(proj, task.id)}
                        className="w-full flex items-center gap-2.5 text-left text-xs py-1 text-slate-200 hover:text-white disabled:opacity-70 cursor-pointer"
                      >
                        {task.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-500 shrink-0" />
                        )}
                        <span className={task.done ? 'line-through text-slate-500' : ''}>{task.title}</span>
                      </button>
                    ))}
                  </div>

                  {!isLocked && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newTaskInputs[proj.id] || ''}
                        onChange={(e) =>
                          setNewTaskInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTaskToProject(proj);
                          }
                        }}
                        placeholder="Add task..."
                        className="flex-1 bg-[#060913] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none"
                      />
                      <button
                        onClick={() => addTaskToProject(proj)}
                        className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs text-white cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400 truncate max-w-[60%]">
                    Next: <span className="text-slate-200">{proj.nextStep || 'Not set'}</span>
                  </span>

                  {isLocked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Completed</span>
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => changeStatus(proj, proj.status === 'active' ? 'paused' : 'active')}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 cursor-pointer"
                      >
                        {proj.status === 'active' ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        onClick={() => changeStatus(proj, 'completed')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-200 cursor-pointer"
                      >
                        Complete
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg bg-[#0B1122] border border-white/15 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Create Project</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Project Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Micro-Turbofan CAD Model"
                  className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as UserProject['category'])}
                  className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
                >
                  <option value="Engineering">Engineering</option>
                  <option value="Study">Study</option>
                  <option value="Software">Software</option>
                  <option value="Research">Research</option>
                  <option value="Personal">Personal</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Goals, technical scope, or learning objective..."
                className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Immediate Next Step</label>
              <input
                type="text"
                value={nextStep}
                onChange={(e) => setNextStep(e.target.value)}
                placeholder="e.g. Design compressor blades in 3D Studio"
                className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Checklist Tasks (one per line)</label>
              <textarea
                rows={3}
                value={tasksInput}
                onChange={(e) => setTasksInput(e.target.value)}
                placeholder={'Research intake geometry\nAssemble turbine rotor\nExport STL preview'}
                className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-white/10 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
              >
                Create Project
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
