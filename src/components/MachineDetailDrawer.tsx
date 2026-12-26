import { useEffect, useState } from 'react';
import { ArrowRight, ArrowRightLeft, Pencil, Trash2, X } from 'lucide-react';
import {
  MACHINE_STATUS_LABELS,
  displayLocationLabel,
  type MachineRecord,
  type ProjectRecord,
  type TransferRecord,
} from '../types';
import { fetchMachineTransfers, deleteTransferRecord } from '../lib/db';
import { formatDisplayDate, formatDurationLabel } from '../lib/validation';
import { statusTextColor } from './FleetTable';

interface MachineDetailDrawerProps {
  uid: string;
  machine: MachineRecord | null;
  projects: ProjectRecord[];
  historyRefreshKey: number;
  onClose: () => void;
  onEdit: (machine: MachineRecord) => void;
  onTransfer: (machine: MachineRecord) => void;
  onDelete: (machine: MachineRecord) => void;
}

export function MachineDetailDrawer({
  uid,
  machine,
  projects,
  historyRefreshKey,
  onClose,
  onEdit,
  onTransfer,
  onDelete,
}: MachineDetailDrawerProps) {
  const [history, setHistory] = useState<TransferRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    if (!machine) {
      setHistory([]);
      return;
    }
    let active = true;
    setLoadingHistory(true);
    setHistoryError(null);
    fetchMachineTransfers(uid, machine.id)
      .then((records) => {
        if (active) setHistory(records);
      })
      .catch((err) => {
        if (active) {
          setHistoryError(
            err instanceof Error ? err.message : 'Could not load transfer history.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [uid, machine, historyRefreshKey]);

  if (!machine) return null;

  const handleRemoveTransfer = async (transferId: string) => {
    try {
      await deleteTransferRecord(machine.id, transferId);
      setHistory((prev) => prev.filter((item) => item.id !== transferId));
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Could not delete transfer entry.');
    }
  };

  return (
    <div
      className="anim-fade-in fixed inset-0 z-40 flex justify-end bg-[#0E141B]/35 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${machine.serialNumber}`}
    >
      <aside
        className="anim-drawer-in w-full max-w-lg bg-white border-l border-[#E2E6EB] h-full flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E2E6EB] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs mb-1">
              <span className="font-mono tabular-nums font-medium text-[#4F5A66]">
                {machine.serialNumber}
              </span>
              <span className="text-[#C1C9D2]" aria-hidden="true">
                ·
              </span>
              <span className={`font-medium ${statusTextColor(machine.status)}`}>
                {MACHINE_STATUS_LABELS[machine.status]}
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold text-[#14191F] truncate">
              {machine.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 text-[#6E7B88] hover:text-[#14191F] hover:bg-[#F1F3F5] rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action row */}
        <div className="px-6 py-3 border-b border-[#E2E6EB] bg-[#FAFBFC] flex items-center gap-2">
          <button
            type="button"
            onClick={() => onTransfer(machine)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#D95D24] text-white rounded-md hover:bg-[#C1501D] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            Transfer Machine
          </button>
          <button
            type="button"
            onClick={() => onEdit(machine)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#E2E6EB] text-[#14191F] rounded-md hover:bg-[#F6F7F8] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Details
          </button>
          <button
            type="button"
            onClick={() => onDelete(machine)}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-red-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 px-6 py-6 space-y-8">
          {/* Current assignment */}
          <section>
            <h3 className="text-xs font-medium text-[#6E7B88] mb-3">Current Assignment</h3>
            <div className="border-t border-b border-[#E2E6EB] divide-y divide-[#E2E6EB] text-sm">
              <div className="py-3 flex items-start justify-between gap-4">
                <span className="text-[#6E7B88] pt-0.5">Project</span>
                <div className="text-right min-w-0">
                  {machine.currentProjectId &&
                  projects.find((p) => p.id === machine.currentProjectId) ? (
                    <>
                      <div className="font-mono tabular-nums text-lg font-semibold text-[#14191F] tracking-tight">
                        {projects.find((p) => p.id === machine.currentProjectId)!.code}
                      </div>
                      <div className="text-xs text-[#4F5A66]">
                        {machine.currentProjectName}
                      </div>
                      {machine.currentLine && (
                        <div className="font-mono text-xs font-medium text-[#D95D24] mt-0.5">
                          Line: {machine.currentLine}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="font-medium text-[#14191F]">
                      {displayLocationLabel(machine.currentProjectId, machine.currentProjectName)}
                    </span>
                  )}
                </div>
              </div>
              {machine.previousProjectName && (
                <div className="py-3 flex items-start justify-between gap-4">
                  <span className="text-[#6E7B88] pt-0.5">Came From</span>
                  <div className="text-right min-w-0">
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#14191F]">
                      {machine.previousProjectId &&
                      projects.find((p) => p.id === machine.previousProjectId)
                        ? projects.find((p) => p.id === machine.previousProjectId)!.code
                        : displayLocationLabel(
                            machine.previousProjectId ?? '',
                            machine.previousProjectName,
                          )}
                      {machine.previousLine ? (
                        <span className="text-[#D95D24]"> · {machine.previousLine}</span>
                      ) : null}
                    </div>
                    {machine.previousProjectId &&
                      projects.find((p) => p.id === machine.previousProjectId) && (
                        <div className="text-xs text-[#4F5A66] truncate max-w-[240px]">
                          {machine.previousProjectName}
                        </div>
                      )}
                    {machine.previousMoveDate && (
                      <div className="font-mono tabular-nums text-[11px] text-[#6E7B88] mt-0.5">
                        Moved {formatDisplayDate(machine.previousMoveDate)}
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#6E7B88]">Received Date</span>
                <span className="font-mono tabular-nums font-medium text-[#14191F]">
                  {formatDisplayDate(machine.receivedDate)}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#6E7B88]">Transfer Date</span>
                <span className="font-mono tabular-nums font-medium text-[#14191F]">
                  {machine.transferDate ? formatDisplayDate(machine.transferDate) : 'Not scheduled'}
                </span>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <span className="text-[#6E7B88]">Duration on Site</span>
                <span className="font-mono tabular-nums text-[#4F5A66]">
                  {formatDurationLabel(machine.receivedDate, machine.transferDate)}
                </span>
              </div>
            </div>
          </section>

          {/* Specs */}
          <section>
            <h3 className="text-xs font-medium text-[#6E7B88] mb-3">Machine Specifications</h3>
            <div className="grid grid-cols-2 gap-4 text-sm border-t border-b border-[#E2E6EB] py-4">
              <div>
                <div className="text-xs text-[#6E7B88] mb-0.5">Manufacturer</div>
                <div className="font-medium text-[#14191F]">{machine.manufacturer || '—'}</div>
              </div>
              <div>
                <div className="text-xs text-[#6E7B88] mb-0.5">Excavation Type</div>
                <div className="font-medium text-[#14191F]">{machine.machineType}</div>
              </div>
              <div>
                <div className="text-xs text-[#6E7B88] mb-0.5">Bore Diameter</div>
                <div className="font-mono tabular-nums font-medium text-[#14191F]">
                  {machine.diameterMeters.toFixed(1)} m
                </div>
              </div>
              <div>
                <div className="text-xs text-[#6E7B88] mb-0.5">Serial Number</div>
                <div className="font-mono tabular-nums font-medium text-[#14191F]">
                  {machine.serialNumber}
                </div>
              </div>
            </div>
            {machine.notes && (
              <p className="mt-4 text-sm text-[#4F5A66] leading-relaxed">{machine.notes}</p>
            )}
          </section>

          {/* Movement & Transfer History */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-medium text-[#6E7B88]">Movement History</h3>
              <span className="font-mono tabular-nums text-xs text-[#6E7B88]">
                {history.length} {history.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {loadingHistory ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-14 bg-[#F1F3F5] rounded-md" />
                <div className="h-14 bg-[#F1F3F5] rounded-md" />
              </div>
            ) : historyError ? (
              <p className="text-xs text-red-700">{historyError}</p>
            ) : history.length === 0 ? (
              <div className="py-8 border-t border-b border-[#E2E6EB] text-center">
                <p className="text-sm text-[#4F5A66] mb-1">No prior movements logged</p>
                <p className="text-xs text-[#8C96A2]">
                  Every time you transfer, reassign a line, or send this machine to Workshop or
                  maintenance, where it came from will be logged here automatically.
                </p>
              </div>
            ) : (
              <div className="border-t border-[#E2E6EB] divide-y divide-[#E2E6EB]">
                {history.map((item) => {
                  const fromCode = item.fromProjectId
                    ? projects.find((p) => p.id === item.fromProjectId)?.code
                    : undefined;
                  const toCode = item.toProjectId
                    ? projects.find((p) => p.id === item.toProjectId)?.code
                    : undefined;
                  const fromLabel = fromCode
                    ? `${fromCode} — ${item.fromProjectName}`
                    : displayLocationLabel(item.fromProjectId, item.fromProjectName);
                  const toLabel = toCode
                    ? `${toCode} — ${item.toProjectName}`
                    : displayLocationLabel(item.toProjectId, item.toProjectName);

                  return (
                    <div key={item.id} className="py-4 group">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-[#14191F]">
                            <span>
                              {fromLabel}
                              {item.fromLine ? ` (${item.fromLine})` : ''}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#6E7B88] shrink-0" />
                            <span>
                              {toLabel}
                              {item.toLine ? ` (${item.toLine})` : ''}
                            </span>
                          </div>
                          <div className="font-mono tabular-nums text-xs text-[#6E7B88] mt-1">
                            Received {formatDisplayDate(item.receivedDate)} · Moved{' '}
                            {formatDisplayDate(item.transferDate)} ·{' '}
                            {formatDurationLabel(item.receivedDate, item.transferDate)}
                          </div>
                        {item.notes && (
                          <p className="text-xs text-[#4F5A66] mt-1.5 leading-relaxed">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveTransfer(item.id)}
                        aria-label="Delete transfer history entry"
                        title="Remove history entry"
                        className="p-1 text-[#8C96A2] hover:text-[#B91C1C] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
