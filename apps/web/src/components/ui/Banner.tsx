import { Info } from "lucide-react";

export function DisclaimerBanner() {
  return (
    <div
      role="note"
      className="flex gap-3 rounded-lg bg-info-bg p-3 text-sm text-info inset-ring inset-ring-info/20"
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        Vouchers and payment proofs strengthen your records for an audit. They
        do not replace an eTIMS invoice. Tax figures are estimates, not legal
        advice.
      </p>
    </div>
  );
}
