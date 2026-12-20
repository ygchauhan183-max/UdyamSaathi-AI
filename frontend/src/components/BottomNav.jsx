import {
  CheckCircle2,
  ClipboardList,
  Landmark,
  MessageCircleHeart,
  Store,
} from "lucide-react";

const TAB_ITEMS = [
  { id: "saathi", icon: MessageCircleHeart },
  { id: "validate", icon: CheckCircle2 },
  { id: "plan", icon: ClipboardList },
  { id: "schemes", icon: Landmark },
  { id: "run", icon: Store },
];

export default function BottomNav({ activeTab, onSelectTab, t }) {
  return (
    <nav
      aria-label="Main navigation"
      className="safe-bottom bg-white border-t border-surface-border px-1.5 py-1.5 grid grid-cols-5 gap-0.5 shrink-0"
    >
      {TAB_ITEMS.map(({ id, icon: Icon }) => {
        const active = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTab(id)}
            className={`tap-target flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 px-1 transition ${
              active
                ? "text-accent-dark bg-primary-soft border border-primary-border font-bold"
                : "text-surface-muted hover:text-surface-ink border border-transparent"
            }`}
          >
            <Icon className={`w-5 h-5 ${active ? "stroke-[2.4]" : "stroke-[1.8]"}`} />
            <span className="text-[10.5px] leading-tight text-center truncate max-w-full">
              {t.tabs[id]}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
