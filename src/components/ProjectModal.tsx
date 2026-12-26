import { useEffect, useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import {
  PROJECT_STATUS_LABELS,
  type ProjectInput,
  type ProjectRecord,
  type ProjectStatus,
} from '../types';
import { FIELD_LIMITS, sanitizeLines, validateProjectInput } from '../lib/validation';

interface ProjectModalProps {
  open: boolean;
  project: ProjectRecord | null;
  onClose: () => void;
  onSave: (input: ProjectInput, projectId?: string) => Promise<void>;
}

export function ProjectModal({ open, project, onClose, onSave }: ProjectModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<string[]>([]);
  const [lineDraft, setLineDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (project) {
      setName(project.name);
      setCode(project.code);
      setLocation(project.location);
      setStatus(project.status);
      setNotes(project.notes);
      setLines(project.lines ?? []);
    } else {
      setName('');
      setCode('');
      setLocation('');
      setStatus('active');
      setNotes('');
      setLines([]);
    }
    setLineDraft('');
    setError(null);
  }, [open, project]);

  if (!open) return null;

  const handleAddLine = () => {
    const trimmed = lineDraft.trim().slice(0, FIELD_LIMITS.lineName);
    if (!trimmed) return;
    if (lines.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      setLineDraft('');
      return;
    }
    if (lines.length >= FIELD_LIMITS.maxLines) {
      setError(`Maximum of ${FIELD_LIMITS.maxLines} lines per project.`);
      return;
    }
    setLines((prev) => [...prev, trimmed]);
    setLineDraft('');
  };

  const handleRemoveLine = (index: number) => {
    setLines((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const pending = lineDraft.trim();
    const mergedLines = sanitizeLines(pending ? [...lines, pending] : lines);
    const payload: ProjectInput = { name, code, location, status, notes, lines: mergedLines };
    const validationErr = validateProjectInput(payload);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(payload, project?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="anim-fade-in fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0E141B]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      onClick={onClose}
    >
      <div
        className="anim-modal-pop w-full max-w-md bg-white border border-[#E2E6EB] rounded-lg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E2E6EB] flex items-center justify-between">
          <h2 id="project-modal-title" className="font-display text-lg font-semibold text-[#14191F]">
            {project ? `Edit ${project.code}` : 'New Project'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#6E7B88] hover:text-[#14191F] hover:bg-[#F1F3F5] rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {error && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
              Project Name *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.projectName}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Metro Line 4 — North Drive"
              className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
                Project Code *
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.projectCode}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. ML4-N"
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none cursor-pointer"
              >
                {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {PROJECT_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">Location</label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.projectLocation}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Dubai"
              className="w-full h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
            />
          </div>

          <div className="pt-2 border-t border-[#E2E6EB]">
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">
              Project Lines <span className="text-[#8C96A2] font-normal">(e.g. Line 1, Drive A)</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={FIELD_LIMITS.lineName}
                value={lineDraft}
                onChange={(e) => setLineDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLine();
                  }
                }}
                placeholder="Enter line name and press Add"
                className="flex-1 h-9 px-3 text-sm bg-white border border-[#D4DAE1] rounded-md text-[#14191F] focus:border-[#1B2A38] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddLine}
                className="inline-flex items-center gap-1 h-9 px-3 text-xs font-medium bg-[#F1F4F7] text-[#1B2A38] hover:bg-[#E2E8EE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            {lines.length > 0 && (
              <div className="mt-2.5 border-t border-[#ECEFF3] divide-y divide-[#ECEFF3] max-h-32 overflow-y-auto">
                {lines.map((line, idx) => (
                  <div
                    key={`${line}-${idx}`}
                    className="py-1.5 flex items-center justify-between gap-2 text-xs text-[#14191F]"
                  >
                    <span className="font-mono tabular-nums truncate">{line}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(idx)}
                      aria-label={`Remove ${line}`}
                      className="p-0.5 text-[#8C96A2] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4F5A66] mb-1.5">Notes</label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.projectNotes}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional scope, shaft location, or schedule remarks…"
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
              {saving ? 'Saving…' : project ? 'Save Project' : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
