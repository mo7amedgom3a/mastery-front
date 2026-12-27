import type { GiftDetails } from "@/features/checkout/api/use-start-checkout";

/** Who gets it, above the payment step. */
export function GiftSummary({ gift, onEdit, disabled }: { gift: GiftDetails; onEdit: () => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-control bg-surface-alt px-4 py-3 text-sm leading-6">
      <p className="m-0 min-w-0">
        هدية إلى <strong className="wrap-anywhere">{gift.recipientName.trim()}</strong>
        <br />
        <bdi dir="ltr" className="break-all text-fg-muted">
          {gift.recipientEmail.trim()}
        </bdi>
      </p>
      <button type="button" className="ma-link shrink-0 font-semibold" onClick={onEdit} disabled={disabled}>
        تعديل
      </button>
    </div>
  );
}
