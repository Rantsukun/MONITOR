import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  CENTRAL_YARD_LABEL,
  MACHINE_STATUS_LABELS,
  MACHINE_TYPES,
  type MachineInput,
  type MachineRecord,
  type MachineStatus,
  type MachineType,
  type ProjectRecord,
} from '../types';
import { FIELD_LIMITS, formatWeekday, todayIso, validateMachineInput } from '../lib/validation';

interface MachineModalProps {
  open: boolean;
  machine: MachineRecord | null;
  projects: ProjectRecord[];
  onClose: () => void;
  onSave: (input: MachineInput, machineId?: string) => Promise<void>;
  onOpenNewProject: () => void;
}

export function MachineModal({
  open,
  machine,
  projects,
  onClose,
  onSave,
  onOpenNewProject,
}: MachineModalProps) {
  const [serialNumber, setSerialNumber] = useState('');
  const [name, setName] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [machineType, setMachineType] = useState<MachineType>('EPB Shield');
  const [diameterMeters, setDiameterMeters] = useState('8.5');
  const [currentProjectId, setCurrentProjectId] = useState('');
  const [currentLine, setCurrentLine] = useState('');
  const [receivedDate, setReceivedDate] = useState(todayIso());
  const [transferDate, setTransferDate] = useState('');
  const [status, setStatus] = useState<MachineStatus>('active');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (machine) {
      setSerialNumber(machine.serialNumber);
      setName(machine.name);
      setManufacturer(machine.manufacturer);
      setMachineType(machine.machineType);
      setDiameterMeters(String(machine.diameterMeters));
      setCurrentProjectId(machine.currentProjectId);
      setCurrentLine(machine.currentLine ?? '');
      setReceivedDate(machine.receivedDate);
      setTransferDate(machine.transferDate);
      setStatus(machine.status);
      setNotes(machine.notes);
    } else {
      setSerialNumber('');
      setName('');
      setManufacturer('');
      setMachineType('EPB Shield');
      setDiameterMeters('8.5');
      setCurrentProjectId(projects[0]?.id ?? '');
      setCurrentLine('');
      setReceivedDate(todayIso());
      setTransferDate('');
      setStatus(projects[0] ? 'active' : 'yard');
      setNotes('');
    }
    setError(null);
  }, [open, machine, projects]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const project = projects.find((p) => p.id === currentProjectId);
    const payload: MachineInput = {
      serialNumber,
      name,
      manufacturer,
      machineType,
      diameterMeters: Number(diameterMeters),
      currentProjectId,
      currentProjectName: project ? project.name : CENTRAL_YARD_LABEL,
      currentLine: currentProjectId ? currentLine : '',
      receivedDate,
      transferDate,
      status,
      notes,
    };

    const validationError = validateMachineInput(payload);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(payload, machine?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save machine.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="anim-fade-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E141B]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="machine-modal-title"
      onClick={onClose}
    >
      <div
        className="anim-modal-pop w-full max-w-xl bg-white border border-[#E2E6EB] rounded-lg shadow-xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E2E6EB] flex items-center justify-between shrink-0">
          <div>
            <h2 id="machine-modal-title" className="font-display text-lg font-semibold text-[#14191F]">
              {machine ? `Edit ${machine.serialNumber}` : 'Add TBM Machine'}
            </h2>
            <p className="text-xs text-[#6E7B88] mt-0.5">
              Record machine identity, assigned project, received date, and transfer date.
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Serial / Machine ID *
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.serialNumber}
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="e.g. TBM-S-1042"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Machine Name / Model *
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.machineName}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Herrenknecht EPB S-1042"
                className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Manufacturer
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.manufacturer}
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="e.g. Herrenknecht"
                className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Machine Type
              </label>
              <select
                value={machineType}
                onChange={(e) => setMachineType(e.target.value as MachineType)}
                className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
              >
                {MACHINE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Diameter (m) *
              </label>
              <input
                type="number"
                required
                step="0.1"
                min={FIELD_LIMITS.diameterMin}
                max={FIELD_LIMITS.diameterMax}
                value={diameterMeters}
                onChange={(e) => setDiameterMeters(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E6EB] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#4F5A66]">
                    Assigned Project
                  </label>
                  <button
                    type="button"
                    onClick={onOpenNewProject}
                    className="text-xs font-medium text-[#D95D24] hover:underline cursor-pointer"
                  >
                    + New Project
                  </button>
                </div>
                <select
                  value={currentProjectId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCurrentProjectId(nextId);
                    setCurrentLine('');
                    if (!nextId && status === 'active') setStatus('yard');
                    if (nextId && status === 'yard') setStatus('active');
                  }}
                  className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
                >
                  <option value="">{CENTRAL_YARD_LABEL}</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MachineStatus)}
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

            {currentProjectId && (() => {
              const selectedProject = projects.find((p) => p.id === currentProjectId);
              const projectLines = selectedProject?.lines ?? [];
              return (
                <div>
                  <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                    Line / Drive <span className="text-[#8C96A2] font-normal">(optional)</span>
                  </label>
                  {projectLines.length > 0 ? (
                    <select
                      value={currentLine}
                      onChange={(e) => setCurrentLine(e.target.value)}
                      className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
                    >
                      <option value="">Unassigned / Select line…</option>
                      {projectLines.map((line) => (
                        <option key={line} value={line}>
                          {line}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.lineName}
                      value={currentLine}
                      onChange={(e) => setCurrentLine(e.target.value)}
                      placeholder="e.g. Line 1, Drive A (or add lines on the Projects tab)"
                      className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
                    />
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                  Received Date *
                </label>
                <input
                  type="date"
                  required
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
                />
                {receivedDate && (
                  <div className="text-[11px] text-[#6E7B88] mt-1">
                    {formatWeekday(receivedDate)}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                  Transfer Date <span className="text-[#8C96A2] font-normal">(optional)</span>
                </label>
                <input
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
                />
                {transferDate && (
                  <div className="text-[11px] text-[#6E7B88] mt-1">
                    {formatWeekday(transferDate)}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">Notes</label>
            <textarea
              rows={3}
              maxLength={FIELD_LIMITS.machineNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mobilization notes, cutterhead configuration, transport remarks…"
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
              className="px-5 py-2 text-sm font-medium bg-[#1B2A38] text-white rounded-md hover:bg-[#243749] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving…' : machine ? 'Save Changes' : 'Add Machine'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
