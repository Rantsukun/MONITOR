import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, X } from 'lucide-react';
import {
  CENTRAL_YARD_LABEL,
  MACHINE_STATUS_LABELS,
  displayLocationLabel,
  type MachineRecord,
  type MachineStatus,
  type ProjectRecord,
} from '../types';
import {
  FIELD_LIMITS,
  formatDisplayDate,
  formatWeekday,
  todayIso,
  validateTransferDates,
} from '../lib/validation';
import type { TransferMachinePayload } from '../lib/db';

interface TransferModalProps {
  open: boolean;
  machine: MachineRecord | null;
  projects: ProjectRecord[];
  onClose: () => void;
  onConfirmTransfer: (payload: TransferMachinePayload) => Promise<void>;
}

export function TransferModal({
  open,
  machine,
  projects,
  onClose,
  onConfirmTransfer,
}: TransferModalProps) {
  const [toProjectId, setToProjectId] = useState('');
  const [toLine, setToLine] = useState('');
  const [transferDate, setTransferDate] = useState(todayIso());
  const [newStatus, setNewStatus] = useState<MachineStatus>('active');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !machine) return;
    const otherProject = projects.find((p) => p.id !== machine.currentProjectId);
    const defaultTo = otherProject ? otherProject.id : '';
    const defaultTransfer =
      machine.transferDate && machine.transferDate >= machine.receivedDate
        ? machine.transferDate
        : todayIso() >= machine.receivedDate
          ? todayIso()
          : machine.receivedDate;

    setToProjectId(defaultTo);
    setToLine('');
    setTransferDate(defaultTransfer);
    setNewStatus(defaultTo ? 'active' : 'yard');
    setNotes('');
    setError(null);
  }, [open, machine, projects]);

  if (!open || !machine) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const dateError = validateTransferDates(machine.receivedDate, transferDate);
    if (dateError) {
      setError(dateError);
      return;
    }

    if (toProjectId === machine.currentProjectId && toLine === (machine.currentLine ?? '')) {
      setError('Select a different destination project, Workshop, or line for this transfer.');
      return;
    }

    const destination = projects.find((p) => p.id === toProjectId);

    setSaving(true);
    setError(null);
    try {
      await onConfirmTransfer({
        machine,
        toProjectId,
        toProjectName: destination ? destination.name : CENTRAL_YARD_LABEL,
        toLine: toProjectId ? toLine : '',
        transferDate,
        newReceivedDate: transferDate,
        newStatus,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record transfer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E141B]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
      onClick={onClose}
    >
      <div
        className="anim-modal-pop w-full max-w-lg bg-white border border-[#E2E6EB] rounded-lg shadow-xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E2E6EB] flex items-center justify-between shrink-0">
          <div>
            <h2 id="transfer-modal-title" className="font-display text-lg font-semibold text-[#14191F]">
              Transfer {machine.serialNumber}
            </h2>
            <p className="text-xs text-[#6E7B88] mt-0.5">
              Closes the current assignment in history and moves the machine to the new project.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#6E7B88] hover:text-[#14191F] hover:bg-[#F1F3F5] rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* From -> Summary */}
          <div className="bg-[#F6F7F8] border border-[#E2E6EB] rounded-md p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#6E7B88] mb-0.5">Departing From</div>
              <div className="text-sm font-semibold text-[#14191F] truncate">
                {displayLocationLabel(machine.currentProjectId, machine.currentProjectName)}
              </div>
              {machine.currentLine && (
                <div className="text-xs font-mono text-[#4F5A66]">{machine.currentLine}</div>
              )}
              <div className="text-xs font-mono tabular-nums text-[#6E7B88] mt-0.5">
                Received {formatDisplayDate(machine.receivedDate)}
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#6E7B88] shrink-0" />
            <div className="min-w-0 text-right">
              <div className="text-[11px] font-medium text-[#6E7B88] mb-0.5">Moving To</div>
              <div className="text-sm font-semibold text-[#D95D24] truncate">
                {projects.find((p) => p.id === toProjectId)?.name || CENTRAL_YARD_LABEL}
              </div>
              {toProjectId && toLine && (
                <div className="text-xs font-mono text-[#D95D24]">{toLine}</div>
              )}
              <div className="text-xs font-mono tabular-nums text-[#6E7B88] mt-0.5">
                {transferDate ? `Transfer ${formatDisplayDate(transferDate)}` : '—'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Destination Project *
              </label>
              <select
                value={toProjectId}
                onChange={(e) => {
                  const id = e.target.value;
                  setToProjectId(id);
                  setToLine('');
                  setNewStatus(id ? 'active' : 'yard');
                }}
                className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
              >
                <option value="">{CENTRAL_YARD_LABEL}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                    {p.id === machine.currentProjectId ? ' (Same project)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                New Status *
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as MachineStatus)}
                className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
              >
                {(Object.keys(MACHINE_STATUS_LABELS) as MachineStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {MACHINE_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {toProjectId && (() => {
            const destProject = projects.find((p) => p.id === toProjectId);
            const destLines = destProject?.lines ?? [];
            return (
              <div>
                <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                  Destination Line / Drive{' '}
                  <span className="text-[#8C96A2] font-normal">(optional)</span>
                </label>
                {destLines.length > 0 ? (
                  <select
                    value={toLine}
                    onChange={(e) => setToLine(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
                  >
                    <option value="">Unassigned / Select line…</option>
                    {destLines.map((line) => (
                      <option key={line} value={line}>
                        {line}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.lineName}
                    value={toLine}
                    onChange={(e) => setToLine(e.target.value)}
                    placeholder="e.g. Line 1, Drive B"
                    className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
                  />
                )}
              </div>
            );
          })()}

          <div>
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
              Transfer Date *
            </label>
            <input
              type="date"
              required
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
              className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
            />
            {transferDate && (
              <div className="text-[11px] text-[#6E7B88] mt-1">{formatWeekday(transferDate)}</div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
              Transfer Notes
            </label>
            <textarea
              rows={3}
              maxLength={FIELD_LIMITS.transferNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Transport carrier, gantry disassembly status, inspection remarks…"
              className="w-full p-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none resize-none"
            />
          </div>

          <div className="pt-4 border-t border-[#E2E6EB] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#4F5A66] bg-white border border-[#E2E6EB] rounded-md hover:bg-[#F6F7F8] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium bg-[#D95D24] text-white rounded-md hover:bg-[#C1501D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Recording Transfer…' : 'Confirm Transfer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
