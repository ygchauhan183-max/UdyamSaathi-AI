import { ShieldAlert } from "lucide-react";

export default function SafetyBanner({ text }) {
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-xl border border-primary-border bg-primary-soft px-3 py-2 text-[11.5px] leading-snug text-espresso"
    >
      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-accent-dark" />
      <span>{text}</span>
    </div>
  );
}
