import { Boxes, Layers, Clock, MapPin } from "lucide-react";
import { PageHeader } from "./PageHeader";
import { CATEGORIES, LOCATIONS, type InventoryItem } from "./data";

interface AnalyticsProps {
  items: InventoryItem[];
}

export function Analytics({ items }: AnalyticsProps) {
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const pending = items.filter((i) => i.status === "pending").length;

  const stats = [
    { label: "Distinct Items", value: items.length, Icon: Boxes },
    { label: "Total Units", value: totalUnits, Icon: Layers },
    { label: "Pending Review", value: pending, Icon: Clock },
    { label: "Locations", value: LOCATIONS.length, Icon: MapPin },
  ];

  const byCategory = CATEGORIES.map((cat) => ({
    label: cat,
    value: items
      .filter((i) => i.category === cat)
      .reduce((s, i) => s + i.quantity, 0),
  })).sort((a, b) => b.value - a.value);

  const max = Math.max(1, ...byCategory.map((c) => c.value));

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Overview" subtitle="Catalog analytics across the parish" />
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(({ label, value, Icon }) => (
            <div
              key={label}
              className="rounded-[6px] border border-[var(--border)] bg-white p-5"
            >
              <Icon size={18} strokeWidth={1.75} className="text-[var(--muted-foreground)]" />
              <div className="mt-4 text-[30px] font-semibold tabular-nums text-[#111111]">
                {value}
              </div>
              <div className="mt-1 text-[12px] text-[var(--muted-foreground)]">
                {label}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-[6px] border border-[var(--border)] bg-white p-6">
          <h2 className="text-[14px] font-semibold text-[#111111]">
            Units by Category
          </h2>
          <div className="mt-5 space-y-4">
            {byCategory.map((c) => (
              <div key={c.label} className="grid grid-cols-[110px_1fr_32px] items-center gap-3 sm:grid-cols-[160px_1fr_40px] sm:gap-4">
                <span className="truncate text-[13px] text-[#111111]">
                  {c.label}
                </span>
                <div className="h-3 rounded-[4px] bg-[var(--muted)]">
                  <div
                    className="h-3 rounded-[4px] bg-black"
                    style={{ width: `${(c.value / max) * 100}%` }}
                  />
                </div>
                <span className="text-right text-[13px] tabular-nums text-[#111111]">
                  {c.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
