import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <div
      className="anim-fade-in fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0E141B]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        className="anim-modal-pop w-full max-w-md bg-white border border-[#E2E6EB] rounded-lg shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <h2 className="font-display text-lg font-semibold text-[#14191F]">{title}</h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="p-1 text-[#6E7B88] hover:text-[#14191F] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-[#4F5A66] leading-relaxed mb-6">{description}</p>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-[#4F5A66] bg-white border border-[#E2E6EB] rounded-md hover:bg-[#F6F7F8] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium bg-[#B91C1C] text-white rounded-md hover:bg-[#991B1B] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {busy ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
