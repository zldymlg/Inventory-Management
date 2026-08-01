import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Boxes, Layers, Clock, MapPin, PieChart as PieChartIcon, TrendingUp } from "lucide-react";
import { PageHeader } from "./PageHeader";
import { CATEGORIES, LOCATIONS, type InventoryItem } from "./data";

interface AnalyticsProps {
  items: InventoryItem[];
}

export function Analytics({ items }: AnalyticsProps) {
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const pending = items.filter((i) => i.status === "pending").length;
  const approved = items.filter((i) => i.status === "approved").length;
  const rejected = items.filter((i) => i.status === "rejected").length;
  const draft = items.filter((i) => i.status === "draft").length;

  const stats = [
    { label: "Distinct Items", value: items.length, Icon: Boxes },
    { label: "Total Units", value: totalUnits, Icon: Layers },
    { label: "Pending Review", value: pending, Icon: Clock },
    { label: "Locations", value: LOCATIONS.length, Icon: MapPin },
  ];

  const statusData = [
    { name: "Approved", value: approved, fill: "#111111" },
    { name: "Pending", value: pending, fill: "#6b7280" },
    { name: "Rejected", value: rejected, fill: "#d97706" },
    { name: "Draft", value: draft, fill: "#d1d5db" },
  ].filter((entry) => entry.value > 0);

  const byCategory = CATEGORIES.map((cat) => ({
    label: cat,
    value: items
      .filter((i) => i.category === cat)
      .reduce((s, i) => s + i.quantity, 0),
  })).sort((a, b) => b.value - a.value);

  const byLocation = LOCATIONS.map((location) => ({
    label: location,
    value: items.filter((item) => item.location === location).reduce((sum, item) => sum + item.quantity, 0),
  })).sort((a, b) => b.value - a.value);

  const recentDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return date.toISOString().slice(0, 10);
  });

  const trendData = recentDays.map((date) => ({
    date,
    submissions: items.filter((item) => item.submittedAt === date).length,
    units: items.filter((item) => item.submittedAt === date).reduce((sum, item) => sum + item.quantity, 0),
  }));

  const max = Math.max(1, ...byCategory.map((c) => c.value));
  const maxLocation = Math.max(1, ...byLocation.map((c) => c.value));
  const totalStatus = statusData.reduce((sum, item) => sum + item.value, 0);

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

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[6px] border border-[var(--border)] bg-white p-6">
            <div className="flex items-center gap-2">
              <TrendingUp size={16} strokeWidth={1.75} className="text-[var(--muted-foreground)]" />
              <h2 className="text-[14px] font-semibold text-[#111111]">
                Units by Category
              </h2>
            </div>
            <div className="mt-5 h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCategory} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" allowDecimals={false} stroke="var(--muted-foreground)" />
                  <YAxis type="category" dataKey="label" width={140} stroke="var(--muted-foreground)" tickLine={false} axisLine={false} />
                  <Tooltip
                    cursor={{ fill: "rgba(0,0,0,0.04)" }}
                    contentStyle={{ borderRadius: 8, border: "1px solid var(--border)" }}
                  />
                  <Bar dataKey="value" fill="#111111" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[6px] border border-[var(--border)] bg-white p-6">
            <div className="flex items-center gap-2">
              <PieChartIcon size={16} strokeWidth={1.75} className="text-[var(--muted-foreground)]" />
              <h2 className="text-[14px] font-semibold text-[#111111]">
                Inventory Status
              </h2>
            </div>
            <div className="mt-5 flex h-[320px] items-center justify-center">
              {totalStatus > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={68}
                      outerRadius={110}
                      paddingAngle={3}
                    >
                      {statusData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ borderRadius: 8, border: "1px solid var(--border)" }}
                    />
                    <Legend verticalAlign="bottom" />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-center text-[13px] text-[var(--muted-foreground)]">
                  No inventory status data yet.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[6px] border border-[var(--border)] bg-white p-6 xl:col-span-2">
            <div className="flex items-center gap-2">
              <TrendingUp size={16} strokeWidth={1.75} className="text-[var(--muted-foreground)]" />
              <h2 className="text-[14px] font-semibold text-[#111111]">
                Submission Trend
              </h2>
            </div>
            <div className="mt-5 h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" stroke="var(--muted-foreground)" tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} stroke="var(--muted-foreground)" tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: 8, border: "1px solid var(--border)" }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="submissions" stroke="#111111" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                  <Line type="monotone" dataKey="units" stroke="#6b7280" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[6px] border border-[var(--border)] bg-white p-6 xl:col-span-2">
            <h2 className="text-[14px] font-semibold text-[#111111]">
              Location Distribution
            </h2>
            <div className="mt-5 space-y-4">
              {byLocation.map((location) => (
                <div key={location.label} className="grid grid-cols-[110px_1fr_32px] items-center gap-3 sm:grid-cols-[160px_1fr_40px] sm:gap-4">
                  <span className="truncate text-[13px] text-[#111111]">
                    {location.label}
                  </span>
                  <div className="h-3 rounded-[4px] bg-[var(--muted)]">
                    <div
                      className="h-3 rounded-[4px] bg-black"
                      style={{ width: `${(location.value / maxLocation) * 100}%` }}
                    />
                  </div>
                  <span className="text-right text-[13px] tabular-nums text-[#111111]">
                    {location.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
