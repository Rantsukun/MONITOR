import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CENTRAL_YARD_LABEL,
  MACHINE_STATUS_LABELS,
  displayLocationLabel,
  type MachineRecord,
  type MachineStatus,
  type ProjectRecord,
} from '../types';
import {
  diffDays,
  exportMachinesCsv,
  formatDisplayDate,
  formatDurationLabel,
  isTransferPast,
  isTransferUpcoming,
  todayIso,
} from '../lib/validation';

const YARD_IMAGE_PATH = '/src/assets/images/tbm_yard_segments_1798178534443.jpg';

type StatusFilter = 'all' | 'active' | 'scheduled_transfer' | 'transferred' | 'other';

interface FleetTableProps {
  machines: MachineRecord[];
  projects: ProjectRecord[];
  loading: boolean;
  missingAvnCount: number;
  importingAvn: boolean;
  missingProjectsCount: number;
  importingProjects: boolean;
  onAddMachine: () => void;
  onEditMachine: (machine: MachineRecord) => void;
  onTransferMachine: (machine: MachineRecord) => void;
  onDeleteMachine: (machine: MachineRecord) => void;
  onSelectMachine: (machine: MachineRecord) => void;
  onImportAvn: () => void;
  onImportProjects: () => void;
}

export function statusTextColor(status: MachineStatus): string {
  switch (status) {
    case 'active':
      return 'text-[#15803D]';
    case 'scheduled_transfer':
      return 'text-[#B45309]';
    case 'maintenance':
      return 'text-[#1D4ED8]';
    case 'transferred':
      return 'text-[#475569]';
    case 'yard':
    default:
      return 'text-[#525E6B]';
  }
}

export function FleetTable({
  machines,
  projects,
  loading,
  missingAvnCount,
  importingAvn,
  missingProjectsCount,
  importingProjects,
  onAddMachine,
  onEditMachine,
  onTransferMachine,
  onDeleteMachine,
  onSelectMachine,
  onImportAvn,
  onImportProjects,
}: FleetTableProps) {
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [imgFailed, setImgFailed] = useState(false);

  const projectById = useMemo(() => {
    const map = new Map<string, ProjectRecord>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const metrics = useMemo(() => {
    const activeCount = machines.filter((m) => m.status === 'active').length;
    const scheduledCount = machines.filter((m) => m.status === 'scheduled_transfer').length;
    const upcoming30d = machines.filter(
      (m) => m.transferDate && isTransferUpcoming(m.transferDate, 30),
    ).length;
    const durations = machines
      .map((m) => diffDays(m.receivedDate, m.transferDate || todayIso()))
      .filter((d): d is number => d !== null);
    const avgDays =
      durations.length > 0
        ? Math.round(durations.reduce((sum, d) => sum + d, 0) / durations.length)
        : 0;
    return {
      total: machines.length,
      activeCount,
      scheduledCount,
      upcoming30d,
      avgDays,
      projectCount: projects.length,
    };
  }, [machines, projects.length]);

  const filteredMachines = useMemo(() => {
    const term = search.trim().toLowerCase();
    return machines.filter((m) => {
      if (projectFilter === '__yard__' && m.currentProjectId !== '') return false;
      if (
        projectFilter !== 'all' &&
        projectFilter !== '__yard__' &&
        m.currentProjectId !== projectFilter
      ) {
        return false;
      }

      if (statusFilter === 'active' && m.status !== 'active') return false;
      if (statusFilter === 'scheduled_transfer' && m.status !== 'scheduled_transfer') return false;
      if (statusFilter === 'transferred' && m.status !== 'transferred') return false;
      if (statusFilter === 'other' && m.status !== 'yard' && m.status !== 'maintenance') {
        return false;
      }

      if (!term) return true;
      return (
        m.serialNumber.toLowerCase().includes(term) ||
        m.name.toLowerCase().includes(term) ||
        m.manufacturer.toLowerCase().includes(term) ||
        m.machineType.toLowerCase().includes(term) ||
        displayLocationLabel(m.currentProjectId, m.currentProjectName).toLowerCase().includes(term) ||
        (m.currentLine ?? '').toLowerCase().includes(term)
      );
    });
  }, [machines, search, projectFilter, statusFilter]);

  const onSiteMachines = useMemo(
    () => filteredMachines.filter((m) => m.status === 'active'),
    [filteredMachines],
  );

  const offSiteMachines = useMemo(
    () => filteredMachines.filter((m) => m.status !== 'active'),
    [filteredMachines],
  );

  const hasFilters = search.trim() !== '' || projectFilter !== 'all' || statusFilter !== 'all';

  const offSiteHeading =
    statusFilter === 'scheduled_transfer'
      ? 'Transfer Scheduled'
      : statusFilter === 'transferred'
        ? 'Transferred'
        : statusFilter === 'other'
          ? 'Workshop & Maintenance'
          : 'Workshop & Other Statuses';

  const offSiteSubtitle =
    statusFilter === 'scheduled_transfer'
      ? 'Machines with an upcoming or pending transfer'
      : statusFilter === 'transferred'
        ? 'Previously moved machines'
        : statusFilter === 'other'
          ? 'In workshop or undergoing maintenance'
          : 'In workshop, transfer scheduled, maintenance, or transferred';

  const renderMachineTable = (items: MachineRecord[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[1040px]">
        <thead>
          <tr className="border-b border-[#E2E6EB] bg-[#FAFBFC] text-[12px] font-medium text-[#4F5A66]">
            <th className="py-3 pl-5 pr-3">Machine</th>
            <th className="py-3 px-3">Type · Ø</th>
            <th className="py-3 px-3">Current Project</th>
            <th className="py-3 px-3">Received Date</th>
            <th className="py-3 px-3">Transfer Date</th>
            <th className="py-3 px-3 text-right">Duration</th>
            <th className="py-3 px-3">Status</th>
            <th className="py-3 pl-3 pr-5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E6EB] text-sm">
          {items.map((machine, idx) => {
            const upcoming =
              machine.transferDate &&
              machine.status !== 'transferred' &&
              isTransferUpcoming(machine.transferDate, 30);
            const overdue =
              machine.transferDate &&
              machine.status === 'scheduled_transfer' &&
              isTransferPast(machine.transferDate);

            return (
              <tr
                key={machine.id}
                onClick={() => onSelectMachine(machine)}
                style={{ animationDelay: `${Math.min(idx * 16, 180)}ms` }}
                className="anim-fade-in h-[52px] hover:bg-[#F8F9FB] transition-colors duration-150 cursor-pointer group"
              >
                <td className="py-2.5 pl-5 pr-3">
                  <div className="font-mono tabular-nums text-[12px] font-medium text-[#4F5A66]">
                    {machine.serialNumber}
                  </div>
                  <div className="font-medium text-[#14191F] truncate max-w-[230px]">
                    {machine.name}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-[#4F5A66] whitespace-nowrap">
                  <span>{machine.machineType}</span>
                  <span className="mx-1.5 text-[#C1C9D2]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-[13px] text-[#14191F]">
                    {machine.diameterMeters.toFixed(1)} m
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  {machine.currentProjectId && projectById.get(machine.currentProjectId) ? (
                    <div>
                      <div className="flex items-baseline gap-2 whitespace-nowrap">
                        <span className="font-mono tabular-nums text-[15px] font-semibold tracking-tight text-[#14191F]">
                          {projectById.get(machine.currentProjectId)!.code}
                        </span>
                        {machine.currentLine && (
                          <span className="font-mono text-xs font-medium text-[#D95D24]">
                            {machine.currentLine}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#6E7B88] truncate max-w-[230px]">
                        {machine.currentProjectName ||
                          projectById.get(machine.currentProjectId)!.name}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-[#6E7B88]">
                      {displayLocationLabel(machine.currentProjectId, machine.currentProjectName)}
                    </div>
                  )}
                  {machine.previousProjectName && (
                    <div className="text-[11px] text-[#8C96A2] truncate max-w-[230px] mt-0.5">
                      From:{' '}
                      <span className="font-mono text-[#4F5A66]">
                        {machine.previousProjectId && projectById.get(machine.previousProjectId)
                          ? projectById.get(machine.previousProjectId)!.code
                          : displayLocationLabel(
                              machine.previousProjectId ?? '',
                              machine.previousProjectName,
                            )}
                        {machine.previousLine ? ` · ${machine.previousLine}` : ''}
                      </span>
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 font-mono tabular-nums text-[13px] text-[#14191F] whitespace-nowrap">
                  {formatDisplayDate(machine.receivedDate)}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div
                    className={`font-mono tabular-nums text-[13px] ${
                      overdue
                        ? 'text-[#B91C1C] font-medium'
                        : upcoming
                          ? 'text-[#B45309] font-medium'
                          : machine.transferDate
                            ? 'text-[#14191F]'
                            : 'text-[#8C96A2]'
                    }`}
                  >
                    {machine.transferDate ? formatDisplayDate(machine.transferDate) : '—'}
                  </div>
                  {overdue && (
                    <div className="text-[11px] text-[#B91C1C]">Past scheduled date</div>
                  )}
                  {!overdue && upcoming && (
                    <div className="text-[11px] text-[#B45309]">Within 30 days</div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[13px] text-[#4F5A66] whitespace-nowrap">
                  {formatDurationLabel(machine.receivedDate, machine.transferDate)}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className={`text-xs font-medium ${statusTextColor(machine.status)}`}>
                    {MACHINE_STATUS_LABELS[machine.status]}
                  </span>
                </td>
                <td
                  className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onTransferMachine(machine)}
                      title="Transfer machine to another project"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#1B2A38] bg-[#F1F4F7] hover:bg-[#E2E8EE] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Transfer
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMachine(machine)}
                      aria-label={`Edit ${machine.serialNumber}`}
                      title="Edit machine"
                      className="p-1.5 text-[#6E7B88] hover:text-[#14191F] hover:bg-[#F1F3F5] rounded-md transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMachine(machine)}
                      aria-label={`Delete ${machine.serialNumber}`}
                      title="Delete machine"
                      className="p-1.5 text-[#6E7B88] hover:text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Unboxed 4-column KPI strip separated by hairline borders */}
      <div className="bg-white border border-[#E2E6EB] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E6EB]">
        <div className="px-6 py-5">
          <div className="text-xs font-medium text-[#6E7B88] mb-1.5">Total TBM Units</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono tabular-nums text-2xl font-semibold text-[#14191F]">
              {loading ? '—' : metrics.total}
            </span>
            <span className="text-xs text-[#6E7B88]">
              {loading ? '' : `${metrics.activeCount} on site`}
            </span>
          </div>
        </div>
        <div className="px-6 py-5 border-l border-[#E2E6EB] lg:border-l-0">
          <div className="text-xs font-medium text-[#6E7B88] mb-1.5">Transfers Due (30d)</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono tabular-nums text-2xl font-semibold text-[#B45309]">
              {loading ? '—' : metrics.upcoming30d}
            </span>
            <span className="text-xs text-[#6E7B88]">
              {loading ? '' : `${metrics.scheduledCount} scheduled`}
            </span>
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="text-xs font-medium text-[#6E7B88] mb-1.5">Tracked Projects</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono tabular-nums text-2xl font-semibold text-[#14191F]">
              {loading ? '—' : metrics.projectCount}
            </span>
            <span className="text-xs text-[#6E7B88]">active &amp; planned</span>
          </div>
        </div>
        <div className="px-6 py-5 border-l border-[#E2E6EB] lg:border-l-0">
          <div className="text-xs font-medium text-[#6E7B88] mb-1.5">Avg. Assignment Span</div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono tabular-nums text-2xl font-semibold text-[#14191F]">
              {loading ? '—' : metrics.avgDays}
            </span>
            <span className="text-xs text-[#6E7B88]">days per drive</span>
          </div>
        </div>
      </div>

      {/* Prompt banner when user-provided AVN machines or projects have not yet been imported */}
      {!loading && (missingAvnCount > 0 || missingProjectsCount > 0) && machines.length > 0 && (
        <div className="bg-white border border-[#E2E6EB] rounded-lg px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-[#14191F]">
              Uploaded list ready to import
            </div>
            <div className="text-xs text-[#6E7B88] mt-0.5">
              {[
                missingAvnCount > 0
                  ? `${missingAvnCount} AVN ${missingAvnCount === 1 ? 'machine' : 'machines'}`
                  : null,
                missingProjectsCount > 0
                  ? `${missingProjectsCount} ${missingProjectsCount === 1 ? 'project' : 'projects'}`
                  : null,
              ]
                .filter(Boolean)
                .join(' and ')}{' '}
              not yet in your workspace. Existing IDs and codes are skipped automatically.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {missingProjectsCount > 0 && (
              <button
                type="button"
                onClick={onImportProjects}
                disabled={importingProjects}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {importingProjects
                  ? 'Adding Projects…'
                  : `Add ${missingProjectsCount} ${missingProjectsCount === 1 ? 'Project' : 'Projects'}`}
              </button>
            )}
            {missingAvnCount > 0 && (
              <button
                type="button"
                onClick={onImportAvn}
                disabled={importingAvn}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#D95D24] text-white rounded-md hover:bg-[#C1501D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {importingAvn
                  ? 'Adding Machines…'
                  : `Add ${missingAvnCount} AVN ${missingAvnCount === 1 ? 'Machine' : 'Machines'}`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden">
        <div className="px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <Search className="w-4 h-4 text-[#6E7B88] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, machine, or project…"
                aria-label="Search TBM machines"
                className="w-full h-9 pl-9 pr-8 text-sm bg-[#F6F7F8] border border-[#E2E6EB] rounded-md text-[#14191F] placeholder:text-[#6E7B88] focus:bg-white focus:border-[#1B2A38] focus:outline-none transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E7B88] hover:text-[#14191F] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              aria-label="Filter by project"
              className="h-9 px-3 text-sm bg-[#F6F7F8] border border-[#E2E6EB] rounded-md text-[#14191F] focus:bg-white focus:border-[#1B2A38] focus:outline-none cursor-pointer max-w-[230px]"
            >
              <option value="all">All Projects &amp; Workshop</option>
              <option value="__yard__">{CENTRAL_YARD_LABEL}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between xl:justify-end gap-3">
            {/* Interactive segmented status filter */}
            <div
              role="group"
              aria-label="Filter by machine status"
              className="inline-flex items-center p-0.5 bg-[#F1F3F5] rounded-md border border-[#E2E6EB] overflow-x-auto max-w-full"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'On Site' },
                  { id: 'scheduled_transfer', label: 'Scheduled' },
                  { id: 'transferred', label: 'Transferred' },
                  { id: 'other', label: 'Workshop / Maint.' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#14191F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#4F5A66] hover:text-[#14191F]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {machines.length > 0 && (
              <button
                type="button"
                onClick={() => exportMachinesCsv(filteredMachines)}
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#14191F] bg-white border border-[#E2E6EB] rounded-md hover:bg-[#F6F7F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Content */}
      {loading ? (
        <div className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden divide-y divide-[#E2E6EB]">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="px-5 h-12 flex items-center gap-6 animate-pulse">
                <div className="h-3.5 w-24 bg-[#E9EDF1] rounded" />
                <div className="h-3.5 w-44 bg-[#E9EDF1] rounded" />
                <div className="h-3.5 w-36 bg-[#E9EDF1] rounded hidden md:block" />
                <div className="h-3.5 w-24 bg-[#E9EDF1] rounded ml-auto" />
                <div className="h-3.5 w-24 bg-[#E9EDF1] rounded" />
              </div>
            ))}
          </div>
        ) : machines.length === 0 ? (
          <div className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden p-8 sm:p-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-5 overflow-hidden rounded-md border border-[#E2E6EB] bg-[#E9EDF1] aspect-[4/3]">
              {!imgFailed ? (
                <img
                  src={YARD_IMAGE_PATH}
                  alt="Precast concrete tunnel lining segments stacked in an equipment yard"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#DCE2E8] to-[#EEF1F4]" />
              )}
            </div>
            <div className="md:col-span-7 max-w-lg">
              <h2 className="font-display text-2xl font-semibold text-[#14191F] mb-2">
                No TBM machines recorded yet
              </h2>
              <p className="text-sm text-[#4F5A66] leading-relaxed mb-6">
                Import all {missingAvnCount > 0 ? missingAvnCount : 32} AVN machines from your
                uploaded screenshots into your fleet ledger in one click, or add a machine manually.
                Once imported, assign each unit to a project and set its received and transfer
                dates.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onImportAvn}
                  disabled={importingAvn}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#D95D24] text-white rounded-md hover:bg-[#C1501D] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {importingAvn
                    ? 'Adding AVN Machines…'
                    : `Add ${missingAvnCount > 0 ? missingAvnCount : 32} AVN Machines`}
                </button>
                {missingProjectsCount > 0 && (
                  <button
                    type="button"
                    onClick={onImportProjects}
                    disabled={importingProjects}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {importingProjects
                      ? 'Adding Projects…'
                      : `Add ${missingProjectsCount} Projects`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onAddMachine}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-[#D4DAE1] text-[#14191F] rounded-md hover:bg-[#F6F7F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Single Machine
                </button>
              </div>
            </div>
          </div>
        ) : filteredMachines.length === 0 ? (
          <div className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#14191F] mb-1">
              No machines match your current filters
            </p>
            <p className="text-xs text-[#6E7B88] mb-5">
              Try adjusting your search term, project selection, or status filter.
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setProjectFilter('all');
                  setStatusFilter('all');
                }}
                className="px-4 py-2 text-xs font-medium bg-white border border-[#E2E6EB] text-[#14191F] rounded-md hover:bg-[#F6F7F8] transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
      ) : (
        <div className="space-y-5">
          {(statusFilter === 'all' || statusFilter === 'active') && (
            <section
              aria-label="Machines on site"
              className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E2E6EB] flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-sm font-semibold text-[#15803D]">On Site</h2>
                  <span className="text-[#C1C9D2]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-xs text-[#6E7B88]">
                    {onSiteMachines.length}{' '}
                    {onSiteMachines.length === 1 ? 'machine' : 'machines'}
                  </span>
                </div>
                <span className="hidden sm:inline text-xs text-[#6E7B88]">
                  Currently deployed on project sites
                </span>
              </div>
              {onSiteMachines.length > 0 ? (
                renderMachineTable(onSiteMachines)
              ) : (
                <div className="px-5 py-8 text-center text-xs text-[#6E7B88]">
                  No machines are currently marked On Site.
                </div>
              )}
            </section>
          )}

          {statusFilter !== 'active' && offSiteMachines.length > 0 && (
            <section
              aria-label={offSiteHeading}
              className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E2E6EB] flex items-center justify-between gap-4">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-sm font-semibold text-[#14191F]">{offSiteHeading}</h2>
                  <span className="text-[#C1C9D2]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-xs text-[#6E7B88]">
                    {offSiteMachines.length}{' '}
                    {offSiteMachines.length === 1 ? 'machine' : 'machines'}
                  </span>
                </div>
                <span className="hidden sm:inline text-xs text-[#6E7B88]">{offSiteSubtitle}</span>
              </div>
              {renderMachineTable(offSiteMachines)}
            </section>
          )}

          <div className="px-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6E7B88]">
            <span>
              Showing{' '}
              <span className="font-mono tabular-nums text-[#14191F]">
                {filteredMachines.length}
              </span>{' '}
              of{' '}
              <span className="font-mono tabular-nums text-[#14191F]">{machines.length}</span>{' '}
              machines
              {statusFilter === 'all' && (
                <>
                  <span className="mx-1.5 text-[#C1C9D2]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-[#15803D]">
                    {onSiteMachines.length}
                  </span>{' '}
                  on site
                  <span className="mx-1.5 text-[#C1C9D2]" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-[#4F5A66]">
                    {offSiteMachines.length}
                  </span>{' '}
                  workshop &amp; other
                </>
              )}
            </span>
            <span>Select any row to inspect assignment details and transfer history.</span>
          </div>
        </div>
      )}
    </div>
  );
}
