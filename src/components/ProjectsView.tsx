import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  PROJECT_STATUS_LABELS,
  type MachineRecord,
  type ProjectRecord,
  type ProjectStatus,
} from '../types';
import { FIELD_LIMITS, formatDisplayDate } from '../lib/validation';

interface ProjectsViewProps {
  projects: ProjectRecord[];
  machines: MachineRecord[];
  missingProjectsCount: number;
  importingProjects: boolean;
  onAddProject: () => void;
  onEditProject: (project: ProjectRecord) => void;
  onDeleteProject: (project: ProjectRecord) => void;
  onSelectMachine: (machine: MachineRecord) => void;
  onImportProjects: () => void;
  onAddLine: (project: ProjectRecord, lineName: string) => Promise<void>;
  onRemoveLine: (project: ProjectRecord, lineName: string) => Promise<void>;
  onAssignMachineToLine: (
    machine: MachineRecord,
    project: ProjectRecord,
    lineName: string,
  ) => Promise<void>;
  onUnassignMachineLine: (machine: MachineRecord) => Promise<void>;
}

function projectStatusColor(status: ProjectStatus): string {
  switch (status) {
    case 'active':
      return 'text-[#15803D]';
    case 'planned':
      return 'text-[#B45309]';
    case 'completed':
    default:
      return 'text-[#4F5A66]';
  }
}

interface AssignTbmPickerProps {
  projectCode: string;
  lineName: string;
  disabled: boolean;
  sameProjectUnlined: MachineRecord[];
  yardMachines: MachineRecord[];
  otherProjectMachines: MachineRecord[];
  projectCodeById: Map<string, string>;
  onPick: (machineId: string) => void;
}

function AssignTbmPicker({
  projectCode,
  lineName,
  disabled,
  sameProjectUnlined,
  yardMachines,
  otherProjectMachines,
  projectCodeById,
  onPick,
}: AssignTbmPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filterList = (list: MachineRecord[]) => {
      if (!term) return list;
      return list.filter((m) => {
        const code = projectCodeById.get(m.currentProjectId) ?? '';
        const diam = `${m.diameterMeters.toFixed(1)}m`;
        return (
          m.serialNumber.toLowerCase().includes(term) ||
          m.name.toLowerCase().includes(term) ||
          m.machineType.toLowerCase().includes(term) ||
          diam.includes(term) ||
          String(m.diameterMeters).includes(term) ||
          code.toLowerCase().includes(term) ||
          (m.currentProjectName ?? '').toLowerCase().includes(term) ||
          (m.currentLine ?? '').toLowerCase().includes(term)
        );
      });
    };

    return {
      same: filterList(sameProjectUnlined),
      yard: filterList(yardMachines),
      other: filterList(otherProjectMachines),
    };
  }, [query, sameProjectUnlined, yardMachines, otherProjectMachines, projectCodeById]);

  const totalMatches = matches.same.length + matches.yard.length + matches.other.length;

  const pick = (machineId: string) => {
    setOpen(false);
    setQuery('');
    onPick(machineId);
  };

  return (
    <div ref={containerRef} className="relative w-full md:w-auto">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Assign TBM machine to ${projectCode} ${lineName}`}
        className="h-8 px-2.5 text-xs bg-white border border-[#D4DAE1] rounded-md text-[#14191F] hover:border-[#9AA5B1] focus:border-[#1B2A38] focus:outline-none disabled:opacity-60 transition-colors cursor-pointer w-full md:w-[190px] flex items-center justify-between gap-2 whitespace-nowrap"
      >
        <span className="inline-flex items-center gap-1.5 text-[#4F5A66] truncate">
          <Search className="w-3 h-3 shrink-0 text-[#6E7B88]" />
          <span>{disabled ? 'Assigning…' : 'Assign TBM…'}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-[#6E7B88] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="anim-modal-pop absolute right-0 md:right-0 left-0 md:left-auto mt-1.5 w-full md:w-[290px] bg-white border border-[#D4DAE1] rounded-md shadow-lg z-40 overflow-hidden">
          <div className="p-2 border-b border-[#E2E6EB] bg-[#FAFBFC]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6E7B88] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ID, size, or project…"
                aria-label={`Search TBM machines for ${projectCode} ${lineName}`}
                className="w-full h-8 pl-8 pr-7 text-xs bg-white border border-[#D4DAE1] rounded text-[#14191F] placeholder:text-[#8C96A2] focus:border-[#1B2A38] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6E7B88] hover:text-[#14191F] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div role="listbox" className="max-h-60 overflow-y-auto divide-y divide-[#F0F2F5]">
            {totalMatches === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[#6E7B88]">
                No matching TBMs found.
              </div>
            ) : (
              <>
                {matches.same.length > 0 && (
                  <div className="py-1">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E7B88]">
                      On {projectCode} (no line)
                    </div>
                    {matches.same.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => pick(m.id)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F1F4F7] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-mono tabular-nums text-xs font-medium text-[#14191F] truncate">
                          {m.serialNumber}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#6E7B88] shrink-0">
                          {m.diameterMeters.toFixed(1)} m
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {matches.yard.length > 0 && (
                  <div className="py-1">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E7B88]">
                      Workshop
                    </div>
                    {matches.yard.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => pick(m.id)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F1F4F7] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-mono tabular-nums text-xs font-medium text-[#14191F] truncate">
                          {m.serialNumber}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#6E7B88] shrink-0">
                          {m.diameterMeters.toFixed(1)} m
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {matches.other.length > 0 && (
                  <div className="py-1">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6E7B88]">
                      Other Projects
                    </div>
                    {matches.other.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => pick(m.id)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F1F4F7] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-mono tabular-nums text-xs font-medium text-[#14191F] truncate">
                          {m.serialNumber}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#6E7B88] shrink-0 truncate max-w-[120px]">
                          {projectCodeById.get(m.currentProjectId) ?? 'Project'}
                          {m.currentLine ? ` · ${m.currentLine}` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ProjectsView({
  projects,
  machines,
  missingProjectsCount,
  importingProjects,
  onAddProject,
  onEditProject,
  onDeleteProject,
  onSelectMachine,
  onImportProjects,
  onAddLine,
  onRemoveLine,
  onAssignMachineToLine,
  onUnassignMachineLine,
}: ProjectsViewProps) {
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [draftByProject, setDraftByProject] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<Record<string, string | null>>({});

  const machinesByProject = new Map<string, MachineRecord[]>();
  for (const m of machines) {
    const key = m.currentProjectId || '';
    const existing = machinesByProject.get(key) ?? [];
    existing.push(m);
    machinesByProject.set(key, existing);
  }

  const projectCodeById = new Map<string, string>();
  for (const p of projects) {
    projectCodeById.set(p.id, p.code);
  }

  const handleToggleLines = (projectId: string) => {
    setExpandedProjectId((prev) => (prev === projectId ? null : projectId));
    setInlineError((prev) => ({ ...prev, [projectId]: null }));
  };

  const handleCreateLine = async (e: FormEvent, project: ProjectRecord) => {
    e.preventDefault();
    const raw = (draftByProject[project.id] ?? '').trim();
    if (!raw) {
      setInlineError((prev) => ({ ...prev, [project.id]: 'Enter a line name first.' }));
      return;
    }
    const key = `add:${project.id}`;
    setBusyKey(key);
    setInlineError((prev) => ({ ...prev, [project.id]: null }));
    try {
      await onAddLine(project, raw);
      setDraftByProject((prev) => ({ ...prev, [project.id]: '' }));
    } catch (err) {
      setInlineError((prev) => ({
        ...prev,
        [project.id]: err instanceof Error ? err.message : 'Unable to add line.',
      }));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteLine = async (project: ProjectRecord, lineName: string) => {
    const key = `del:${project.id}:${lineName}`;
    setBusyKey(key);
    setInlineError((prev) => ({ ...prev, [project.id]: null }));
    try {
      await onRemoveLine(project, lineName);
    } catch (err) {
      setInlineError((prev) => ({
        ...prev,
        [project.id]: err instanceof Error ? err.message : 'Unable to remove line.',
      }));
    } finally {
      setBusyKey(null);
    }
  };

  const handleAssign = async (
    project: ProjectRecord,
    lineName: string,
    machineId: string,
  ) => {
    if (!machineId) return;
    const machine = machines.find((m) => m.id === machineId);
    if (!machine) return;
    const key = `assign:${project.id}:${lineName}`;
    setBusyKey(key);
    setInlineError((prev) => ({ ...prev, [project.id]: null }));
    try {
      await onAssignMachineToLine(machine, project, lineName);
    } catch (err) {
      setInlineError((prev) => ({
        ...prev,
        [project.id]: err instanceof Error ? err.message : 'Unable to assign machine.',
      }));
    } finally {
      setBusyKey(null);
    }
  };

  const handleUnassign = async (projectId: string, machine: MachineRecord) => {
    const key = `unassign:${machine.id}`;
    setBusyKey(key);
    setInlineError((prev) => ({ ...prev, [projectId]: null }));
    try {
      await onUnassignMachineLine(machine);
    } catch (err) {
      setInlineError((prev) => ({
        ...prev,
        [projectId]: err instanceof Error ? err.message : 'Unable to unassign machine.',
      }));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {projects.length > 0 && missingProjectsCount > 0 && (
        <div className="bg-white border border-[#E2E6EB] rounded-lg px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-[#14191F]">
              {missingProjectsCount}{' '}
              {missingProjectsCount === 1 ? 'project' : 'projects'} ready to add from your uploaded
              list
            </div>
            <div className="text-xs text-[#6E7B88] mt-0.5">
              Imports P25-985 through P26-1163 into your directory. Existing project codes are
              skipped automatically.
            </div>
          </div>
          <button
            type="button"
            onClick={onImportProjects}
            disabled={importingProjects}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#D95D24] text-white rounded-md hover:bg-[#C1501D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {importingProjects
              ? 'Adding Projects…'
              : `Add ${missingProjectsCount} ${missingProjectsCount === 1 ? 'Project' : 'Projects'}`}
          </button>
        </div>
      )}

      <div className="bg-white border border-[#E2E6EB] rounded-lg">
        <div className="px-6 py-4 border-b border-[#E2E6EB] rounded-t-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#14191F]">
              Tunneling Projects
            </h2>
            <p className="text-xs text-[#6E7B88] mt-0.5">
              Organize active, planned, and completed drives to see which TBM machines are assigned
              to each site and line.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h3 className="font-display text-xl font-semibold text-[#14191F] mb-2">
              No projects added yet
            </h3>
            <p className="text-sm text-[#6E7B88] max-w-md mx-auto mb-6">
              Add all {missingProjectsCount > 0 ? missingProjectsCount : 11} projects from your
              uploaded list in one click, or create a project manually to start assigning TBM
              machines.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {missingProjectsCount > 0 && (
                <button
                  type="button"
                  onClick={onImportProjects}
                  disabled={importingProjects}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#D95D24] text-white rounded-md hover:bg-[#C1501D] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {importingProjects
                    ? 'Adding Projects…'
                    : `Add ${missingProjectsCount} Projects`}
                </button>
              )}
              <button
                type="button"
                onClick={onAddProject}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-[#D4DAE1] text-[#14191F] rounded-md hover:bg-[#F6F7F8] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Single Project
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E6EB]">
            {projects.map((project, idx) => {
              const assigned = machinesByProject.get(project.id) ?? [];
              const projectLines = project.lines ?? [];
              const isExpanded = expandedProjectId === project.id;
              const draft = draftByProject[project.id] ?? '';
              const rowError = inlineError[project.id];

              const sameProjectUnlined = assigned.filter((m) => !m.currentLine);
              const yardMachines = machinesByProject.get('') ?? [];
              const otherProjectMachines = machines.filter(
                (m) => m.currentProjectId !== '' && m.currentProjectId !== project.id,
              );

              return (
                <div
                  key={project.id}
                  style={{ animationDelay: `${Math.min(idx * 25, 220)}ms` }}
                  className="anim-fade-up"
                >
                  <div className="px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start hover:bg-[#FAFBFC] transition-colors duration-150">
                    <div className="lg:col-span-5">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-1">
                        <h3 className="font-mono tabular-nums text-xl sm:text-2xl font-semibold tracking-tight text-[#14191F]">
                          {project.code}
                        </h3>
                        <span className={`text-xs font-medium ${projectStatusColor(project.status)}`}>
                          {PROJECT_STATUS_LABELS[project.status]}
                        </span>
                        {project.location && (
                          <>
                            <span className="text-[#C1C9D2] text-xs" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs text-[#6E7B88]">{project.location}</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-medium text-[#4F5A66] mb-1">
                        {project.name}
                      </div>
                      {projectLines.length > 0 && (
                        <div className="text-xs text-[#6E7B88] mt-1.5">
                          <span className="font-medium text-[#4F5A66]">Lines: </span>
                          <span className="font-mono tabular-nums">
                            {projectLines.join(' · ')}
                          </span>
                        </div>
                      )}
                      {project.notes && (
                        <p className="text-xs text-[#6E7B88] leading-relaxed mt-1">
                          {project.notes}
                        </p>
                      )}
                    </div>

                    <div className="lg:col-span-5">
                      <div className="text-xs font-medium text-[#6E7B88] mb-2">
                        Assigned TBMs ({assigned.length})
                      </div>
                      {assigned.length === 0 ? (
                        <p className="text-xs text-[#8C96A2]">No machines currently assigned.</p>
                      ) : (
                        <div className="divide-y divide-[#ECEFF3] border-t border-b border-[#ECEFF3]">
                          {assigned.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onSelectMachine(m)}
                              className="w-full py-2 flex items-center justify-between gap-4 text-left hover:text-[#D95D24] transition-colors cursor-pointer"
                            >
                              <div className="min-w-0">
                                <span className="font-mono tabular-nums text-xs font-medium text-[#14191F]">
                                  {m.serialNumber}
                                </span>
                                {m.currentLine && (
                                  <>
                                    <span className="mx-1.5 text-[#C1C9D2]" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="font-mono text-xs font-medium text-[#D95D24]">
                                      {m.currentLine}
                                    </span>
                                  </>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-[#6E7B88] whitespace-nowrap shrink-0">
                                {formatDisplayDate(m.receivedDate)} →{' '}
                                {m.transferDate ? formatDisplayDate(m.transferDate) : 'Active'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Stacked Actions: Edit + Delete on top, Add Lines directly below Edit */}
                    <div className="lg:col-span-2 flex flex-col items-start lg:items-end gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditProject(project)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14191F] bg-white border border-[#E2E6EB] rounded-md hover:bg-[#F6F7F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(project)}
                          aria-label={`Delete project ${project.name}`}
                          className="p-1.5 text-[#6E7B88] hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleLines(project.id)}
                        aria-expanded={isExpanded}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isExpanded
                            ? 'bg-[#1B2A38] text-white border-[#1B2A38]'
                            : 'bg-white text-[#D95D24] border-[#E2E6EB] hover:bg-[#FFF6F2] hover:border-[#F2C7B3]'
                        }`}
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        {isExpanded ? 'Hide Lines' : 'Add Lines'}
                      </button>
                    </div>
                  </div>

                  {/* Inline expandable Lines & TBM assignment panel */}
                  {isExpanded && (
                    <div className="anim-fade-up bg-[#FAFBFC] border-t border-[#E2E6EB] px-6 py-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-[#14191F]">
                            Lines for {project.code}
                          </div>
                          <div className="text-xs text-[#6E7B88]">
                            Add tunnel lines below and assign TBM machines directly to each line.
                          </div>
                        </div>

                        <form
                          onSubmit={(e) => handleCreateLine(e, project)}
                          className="flex items-center gap-2 w-full sm:w-auto"
                        >
                          <input
                            type="text"
                            autoFocus
                            maxLength={FIELD_LIMITS.lineName}
                            value={draft}
                            onChange={(e) =>
                              setDraftByProject((prev) => ({
                                ...prev,
                                [project.id]: e.target.value,
                              }))
                            }
                            placeholder="New line name (e.g. Line 1)"
                            aria-label={`New line name for ${project.code}`}
                            className="flex-1 sm:w-56 h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={busyKey === `add:${project.id}`}
                            className="inline-flex items-center gap-1 h-9 px-4 text-xs font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {busyKey === `add:${project.id}` ? 'Adding…' : 'Add'}
                          </button>
                        </form>
                      </div>

                      {rowError && (
                        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                          {rowError}
                        </div>
                      )}

                      {projectLines.length === 0 ? (
                        <div className="border-t border-[#E2E6EB] pt-4 text-xs text-[#6E7B88]">
                          No lines added to {project.code} yet. Type a line name above and press
                          Add.
                        </div>
                      ) : (
                        <div className="border-t border-[#E2E6EB] divide-y divide-[#E2E6EB]">
                          {projectLines.map((line) => {
                            const lineMachines = assigned.filter((m) => m.currentLine === line);
                            const assignBusy = busyKey === `assign:${project.id}:${line}`;
                            const deleteBusy = busyKey === `del:${project.id}:${line}`;

                            return (
                              <div
                                key={line}
                                className="py-3.5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
                              >
                                <div className="md:col-span-3 pt-1">
                                  <div className="font-mono tabular-nums text-sm font-semibold text-[#14191F]">
                                    {line}
                                  </div>
                                  <div className="text-[11px] text-[#6E7B88]">
                                    {lineMachines.length}{' '}
                                    {lineMachines.length === 1 ? 'machine' : 'machines'}
                                  </div>
                                </div>

                                <div className="md:col-span-5 space-y-1.5">
                                  {lineMachines.length === 0 ? (
                                    <div className="text-xs text-[#8C96A2] pt-1.5">
                                      No TBM assigned to this line.
                                    </div>
                                  ) : (
                                    lineMachines.map((m) => (
                                      <div
                                        key={m.id}
                                        className="flex items-center justify-between gap-3 py-1"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => onSelectMachine(m)}
                                          className="min-w-0 text-left hover:text-[#D95D24] transition-colors cursor-pointer"
                                        >
                                          <span className="font-mono tabular-nums text-xs font-medium text-[#14191F]">
                                            {m.serialNumber}
                                          </span>
                                          <span className="mx-1.5 text-[#C1C9D2]" aria-hidden="true">
                                            ·
                                          </span>
                                          <span className="font-mono tabular-nums text-[11px] text-[#6E7B88]">
                                            {formatDisplayDate(m.receivedDate)} →{' '}
                                            {m.transferDate
                                              ? formatDisplayDate(m.transferDate)
                                              : 'Active'}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleUnassign(project.id, m)}
                                          disabled={busyKey === `unassign:${m.id}`}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#4F5A66] hover:text-[#14191F] hover:bg-[#EBEEF2] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                          title="Remove machine from this line"
                                        >
                                          <X className="w-3 h-3" />
                                          Unassign
                                        </button>
                                      </div>
                                    ))
                                  )}
                                </div>

                                <div className="md:col-span-4 flex items-center justify-start md:justify-end gap-2">
                                  <AssignTbmPicker
                                    projectCode={project.code}
                                    lineName={line}
                                    disabled={assignBusy}
                                    sameProjectUnlined={sameProjectUnlined}
                                    yardMachines={yardMachines}
                                    otherProjectMachines={otherProjectMachines}
                                    projectCodeById={projectCodeById}
                                    onPick={(machineId) =>
                                      void handleAssign(project, line, machineId)
                                    }
                                  />

                                  <button
                                    type="button"
                                    disabled={deleteBusy}
                                    onClick={() => void handleDeleteLine(project, line)}
                                    aria-label={`Delete line ${line} from ${project.code}`}
                                    title={`Delete ${line}`}
                                    className="p-1.5 text-[#6E7B88] hover:text-[#B91C1C] hover:bg-red-50 rounded-md disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Workshop summary */}
      {(machinesByProject.get('') ?? []).length > 0 && (
        <div className="bg-white border border-[#E2E6EB] rounded-lg px-6 py-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#14191F]">
                Workshop
              </h3>
              <p className="text-xs text-[#6E7B88]">
                Machines not assigned to a project site.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-[#4F5A66]">
              {(machinesByProject.get('') ?? []).length} units
            </span>
          </div>
          <div className="divide-y divide-[#E2E6EB] border-t border-[#E2E6EB]">
            {(machinesByProject.get('') ?? []).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMachine(m)}
                className="w-full py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAFBFC] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <span className="font-mono tabular-nums text-xs font-medium text-[#14191F]">
                    {m.serialNumber}
                  </span>
                  <span className="mx-2 text-[#C1C9D2]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-sm text-[#4F5A66]">{m.name}</span>
                </div>
                <span className="font-mono tabular-nums text-xs text-[#6E7B88] whitespace-nowrap shrink-0">
                  Received {formatDisplayDate(m.receivedDate)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
