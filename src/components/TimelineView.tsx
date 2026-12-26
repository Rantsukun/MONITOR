import { useMemo, useState } from 'react';
import {
  CENTRAL_YARD_LABEL,
  MACHINE_STATUS_LABELS,
  displayLocationLabel,
  type MachineRecord,
  type MachineStatus,
  type ProjectRecord,
} from '../types';
import { formatDisplayDate, formatDurationLabel, parseIsoDate, todayIso } from '../lib/validation';

interface TimelineViewProps {
  machines: MachineRecord[];
  projects: ProjectRecord[];
  onSelectMachine: (machine: MachineRecord) => void;
  onAddMachine: () => void;
}

function barColor(status: MachineStatus): string {
  switch (status) {
    case 'active':
      return 'bg-[#15803D]';
    case 'scheduled_transfer':
      return 'bg-[#D95D24]';
    case 'maintenance':
      return 'bg-[#1D4ED8]';
    case 'transferred':
      return 'bg-[#64748B]';
    case 'yard':
    default:
      return 'bg-[#94A3B8]';
  }
}

export function TimelineView({
  machines,
  projects,
  onSelectMachine,
  onAddMachine,
}: TimelineViewProps) {
  const [projectFilter, setProjectFilter] = useState('all');

  const projectById = useMemo(() => {
    const map = new Map<string, ProjectRecord>();
    for (const p of projects) map.set(p.id, p);
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    if (projectFilter === 'all') return machines;
    if (projectFilter === '__yard__') return machines.filter((m) => !m.currentProjectId);
    return machines.filter((m) => m.currentProjectId === projectFilter);
  }, [machines, projectFilter]);

  const onSiteMachines = useMemo(
    () => filtered.filter((m) => m.status === 'active'),
    [filtered],
  );

  const offSiteMachines = useMemo(
    () => filtered.filter((m) => m.status !== 'active'),
    [filtered],
  );

  const timeline = useMemo(() => {
    const today = parseIsoDate(todayIso())!;
    if (filtered.length === 0) {
      const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 3, 1));
      const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 6, 1));
      return { startMs: start.getTime(), endMs: end.getTime(), todayPct: 33, ticks: [] };
    }

    let minMs = today.getTime();
    let maxMs = today.getTime();

    for (const m of filtered) {
      const s = parseIsoDate(m.receivedDate);
      const e = m.transferDate ? parseIsoDate(m.transferDate) : today;
      if (s && s.getTime() < minMs) minMs = s.getTime();
      if (s && s.getTime() > maxMs) maxMs = s.getTime();
      if (e && e.getTime() > maxMs) maxMs = e.getTime();
    }

    // Add 30-day padding on each side
    const padMs = 30 * 24 * 60 * 60 * 1000;
    const startMs = minMs - padMs;
    const endMs = Math.max(maxMs + padMs, startMs + 90 * 24 * 60 * 60 * 1000);
    const spanMs = endMs - startMs;

    const todayPct = Math.max(0, Math.min(100, ((today.getTime() - startMs) / spanMs) * 100));

    // Build readable month ticks (~5-8 ticks)
    const ticks: Array<{ label: string; pct: number }> = [];
    const totalMonths = Math.max(1, Math.round(spanMs / (30.44 * 24 * 60 * 60 * 1000)));
    const stepMonths = totalMonths > 24 ? 6 : totalMonths > 12 ? 3 : totalMonths > 6 ? 2 : 1;

    const startDate = new Date(startMs);
    let cursor = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1));
    const fmt = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });

    while (cursor.getTime() < endMs) {
      const pct = ((cursor.getTime() - startMs) / spanMs) * 100;
      if (pct >= 2 && pct <= 98) {
        ticks.push({ label: fmt.format(cursor), pct });
      }
      cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + stepMonths, 1));
    }

    return { startMs, endMs, todayPct, ticks };
  }, [filtered]);

  const spanMs = Math.max(1, timeline.endMs - timeline.startMs);

  return (
    <div className="bg-white border border-[#E2E6EB] rounded-lg overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E2E6EB] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#14191F]">
            Received to Transfer Schedule
          </h2>
          <p className="text-xs text-[#6E7B88] mt-0.5">
            Horizontal spans show each machine&apos;s deployment from received date through scheduled
            or actual transfer date.
          </p>
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          aria-label="Filter timeline by project"
          className="h-9 px-3 text-sm bg-[#F6F7F8] border border-[#E2E6EB] rounded-md text-[#14191F] focus:bg-white focus:border-[#1B2A38] focus:outline-none cursor-pointer"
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

      {/* Legend */}
      <div className="px-6 py-3 border-b border-[#E2E6EB] bg-[#FAFBFC] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#4F5A66]">
        {(
          [
            { status: 'active', label: 'On Site (Open-ended or active)' },
            { status: 'scheduled_transfer', label: 'Transfer Scheduled' },
            { status: 'maintenance', label: 'Maintenance' },
            { status: 'transferred', label: 'Transferred' },
            { status: 'yard', label: 'In Workshop' },
          ] as const
        ).map((item) => (
          <div key={item.status} className="inline-flex items-center gap-2">
            <span className={`w-3 h-2 rounded-[2px] ${barColor(item.status)}`} aria-hidden="true" />
            <span>{item.label}</span>
          </div>
        ))}
        <div className="inline-flex items-center gap-2 ml-auto">
          <span className="w-3 border-t border-dashed border-[#D95D24]" aria-hidden="true" />
          <span className="text-[#D95D24] font-medium">Today ({formatDisplayDate(todayIso())})</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-medium text-[#14191F] mb-1">
            No machine timelines to display
          </p>
          <p className="text-xs text-[#6E7B88] mb-5">
            Add a TBM machine with a received date to visualize its schedule here.
          </p>
          <button
            type="button"
            onClick={onAddMachine}
            className="px-4 py-2 text-sm font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] transition-colors cursor-pointer"
          >
            Add Machine
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Axis Header */}
            <div className="grid grid-cols-12 border-b border-[#E2E6EB] bg-white">
              <div className="col-span-3 px-6 py-2.5 text-xs font-medium text-[#4F5A66] border-r border-[#E2E6EB]">
                Machine / Project
              </div>
              <div className="col-span-9 relative h-9">
                {timeline.ticks.map((tick, idx) => (
                  <div
                    key={idx}
                    style={{ left: `${tick.pct}%` }}
                    className="absolute top-0 bottom-0 flex items-center -translate-x-1/2"
                  >
                    <span className="font-mono tabular-nums text-[11px] text-[#6E7B88] whitespace-nowrap">
                      {tick.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Rows grouped by On Site vs Yard & Other */}
            {(() => {
              const renderTimelineRow = (machine: MachineRecord, rowIdx: number) => {
                const startDate = parseIsoDate(machine.receivedDate);
                const endDate = machine.transferDate
                  ? parseIsoDate(machine.transferDate)
                  : parseIsoDate(todayIso());
                const sMs = startDate ? startDate.getTime() : timeline.startMs;
                const eMs = endDate ? Math.max(endDate.getTime(), sMs) : sMs;

                const leftPct = Math.max(0, Math.min(98, ((sMs - timeline.startMs) / spanMs) * 100));
                const rawWidthPct = ((eMs - sMs) / spanMs) * 100;
                const widthPct = Math.max(1.2, Math.min(100 - leftPct, rawWidthPct));

                return (
                  <button
                    key={machine.id}
                    type="button"
                    onClick={() => onSelectMachine(machine)}
                    className="w-full text-left grid grid-cols-12 items-center hover:bg-[#F8F9FB] transition-colors duration-150 cursor-pointer"
                  >
                    <div className="col-span-3 px-6 py-3.5 border-r border-[#E2E6EB] min-w-0">
                      <div className="font-mono tabular-nums text-[12px] font-medium text-[#4F5A66] truncate">
                        {machine.serialNumber}
                      </div>
                      {machine.currentProjectId && projectById.get(machine.currentProjectId) ? (
                        <div className="flex items-baseline gap-1.5 truncate">
                          <span className="font-mono tabular-nums text-[14px] font-semibold text-[#14191F]">
                            {projectById.get(machine.currentProjectId)!.code}
                          </span>
                          {machine.currentLine && (
                            <span className="font-mono text-[11px] font-medium text-[#D95D24] truncate">
                              · {machine.currentLine}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-[#6E7B88] truncate">
                          {displayLocationLabel(machine.currentProjectId, machine.currentProjectName)}
                        </div>
                      )}
                    </div>

                    <div className="col-span-9 relative h-14 px-0">
                      {/* Grid tick lines */}
                      {timeline.ticks.map((tick, idx) => (
                        <div
                          key={idx}
                          style={{ left: `${tick.pct}%` }}
                          className="absolute top-0 bottom-0 border-l border-[#F0F2F5] pointer-events-none"
                        />
                      ))}

                      {/* Today marker */}
                      <div
                        style={{ left: `${timeline.todayPct}%` }}
                        className="absolute top-0 bottom-0 border-l border-dashed border-[#D95D24]/70 pointer-events-none z-10"
                      />

                      {/* Span Bar */}
                      <div
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          animationDelay: `${Math.min(rowIdx * 24, 240)}ms`,
                        }}
                        title={`${machine.serialNumber}: ${formatDisplayDate(machine.receivedDate)} → ${
                          machine.transferDate ? formatDisplayDate(machine.transferDate) : 'Ongoing'
                        } (${MACHINE_STATUS_LABELS[machine.status]})`}
                        className={`anim-bar-in absolute top-1/2 -translate-y-1/2 h-6 rounded-[3px] ${barColor(machine.status)} flex items-center px-2 overflow-hidden z-20 transition-opacity duration-150 hover:opacity-90`}
                      >
                        <span className="font-mono tabular-nums text-[11px] font-medium text-white whitespace-nowrap truncate">
                          {formatDurationLabel(machine.receivedDate, machine.transferDate)}
                          {!machine.transferDate ? ' · ongoing' : ''}
                        </span>
                      </div>

                      {/* Date readout label right below the bar track */}
                      <div
                        style={{
                          left: leftPct > 65 ? undefined : `${leftPct}%`,
                          right: leftPct > 65 ? `${100 - (leftPct + widthPct)}%` : undefined,
                        }}
                        className="absolute bottom-0.5 font-mono tabular-nums text-[10px] text-[#6E7B88] whitespace-nowrap pointer-events-none"
                      >
                        {formatDisplayDate(machine.receivedDate)} →{' '}
                        {machine.transferDate ? formatDisplayDate(machine.transferDate) : 'Active'}
                      </div>
                    </div>
                  </button>
                );
              };

              return (
                <div>
                  {onSiteMachines.length > 0 && (
                    <div>
                      <div className="px-6 py-2.5 bg-[#FAFBFC] border-b border-[#E2E6EB] flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#15803D]">On Site</span>
                        <span className="text-[#C1C9D2]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#6E7B88]">
                          {onSiteMachines.length}{' '}
                          {onSiteMachines.length === 1 ? 'machine' : 'machines'}
                        </span>
                      </div>
                      <div className="divide-y divide-[#E2E6EB]">
                        {onSiteMachines.map((machine, idx) => renderTimelineRow(machine, idx))}
                      </div>
                    </div>
                  )}

                  {offSiteMachines.length > 0 && (
                    <div className={onSiteMachines.length > 0 ? 'border-t-2 border-[#E2E6EB]' : ''}>
                      <div className="px-6 py-2.5 bg-[#FAFBFC] border-b border-[#E2E6EB] flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#4F5A66]">
                          Workshop &amp; Other Statuses
                        </span>
                        <span className="text-[#C1C9D2]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-xs text-[#6E7B88]">
                          {offSiteMachines.length}{' '}
                          {offSiteMachines.length === 1 ? 'machine' : 'machines'}
                        </span>
                      </div>
                      <div className="divide-y divide-[#E2E6EB]">
                        {offSiteMachines.map((machine, idx) =>
                          renderTimelineRow(machine, onSiteMachines.length + idx),
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
