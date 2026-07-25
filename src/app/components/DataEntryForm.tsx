import { useMemo, useState } from "react";
import { ImagePlus, Send, Save, Plus, Check, Printer, Download, FilePlus2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./PageHeader";
import { QRCode } from "./QRCode";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  CATEGORIES,
  LOCATIONS,
  type InventoryItem,
  type ItemStatus,
} from "./data";

interface DataEntryFormProps {
  onSubmit: (item: Omit<InventoryItem, "id">) => void;
}

const EMPTY = {
  name: "",
  code: "",
  category: "",
  location: "",
  quantity: "1",
  description: "",
};

const ADD_NEW = "__add_new__";

export function DataEntryForm({ onSubmit }: DataEntryFormProps) {
  const [form, setForm] = useState({ ...EMPTY });
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [customLocations, setCustomLocations] = useState<string[]>([]);
  const [addingCategory, setAddingCategory] = useState(false);
  const [addingLocation, setAddingLocation] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newLocation, setNewLocation] = useState("");
  // Item shown on the confirmation / QR screen after a successful submission.
  const [saved, setSaved] = useState<InventoryItem | null>(null);

  const categories = useMemo(
    () => [...CATEGORIES, ...customCategories],
    [customCategories],
  );
  const locations = useMemo(
    () => [...LOCATIONS, ...customLocations],
    [customLocations],
  );

  const set = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const confirmCategory = () => {
    const v = newCategory.trim();
    if (!v) return;
    if (!categories.includes(v)) setCustomCategories((p) => [...p, v]);
    set("category", v);
    setNewCategory("");
    setAddingCategory(false);
  };

  const confirmLocation = () => {
    const v = newLocation.trim();
    if (!v) return;
    if (!locations.includes(v)) setCustomLocations((p) => [...p, v]);
    set("location", v);
    setNewLocation("");
    setAddingLocation(false);
  };

  const submit = (status: ItemStatus) => {
    if (!form.name || !form.code || !form.category) {
      toast.error("Name, code, and category are required.");
      return;
    }
    const item: InventoryItem = {
      id: `itm-${Date.now()}`,
      name: form.name,
      code: form.code,
      category: form.category,
      location: form.location || LOCATIONS[0],
      quantity: Math.max(1, parseInt(form.quantity || "1", 10)),
      description: form.description,
      status,
      submittedBy: "You",
      submittedAt: new Date().toISOString().slice(0, 10),
    };
    onSubmit(item);
    toast.success(
      status === "pending" ? "Item submitted for approval." : "Draft saved.",
    );
    setForm({ ...EMPTY });
    setSaved(item);
  };

  const downloadQr = (item: InventoryItem) => {
    const svg = document.getElementById("saved-qr-svg");
    if (!svg) return;
    const source = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${item.code}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("QR code saved.");
  };

  const labelCls = "eyebrow block mb-1.5";
  const fieldCls =
    "h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0";

  // ---- Confirmation / QR screen ----
  if (saved) {
    return (
      <div className="flex h-full flex-col">
        <PageHeader title="Entry Saved" subtitle="A QR code has been generated for this item" />
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[640px] rounded-[6px] border border-[var(--border)] bg-white p-8">
            <div className="flex flex-col items-center text-center">
              <CheckCircle2 size={28} strokeWidth={1.75} className="text-[#111111]" />
              <h2 className="mt-3 text-[18px] font-semibold text-[#111111]">
                {saved.name}
              </h2>
              <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
                {saved.status === "pending"
                  ? "Submitted for approval and added to the catalog."
                  : "Saved as a draft."}
              </p>

              <div className="mt-6 rounded-[6px] border border-[var(--border)] p-4">
                <QRCode id="saved-qr-svg" value={saved.code} size={200} className="block" />
              </div>
              <div className="mt-3 font-mono text-[14px] text-[#111111]">
                {saved.code}
              </div>
              <div className="text-[12px] text-[var(--muted-foreground)]">
                {saved.category} · {saved.location} · Qty {saved.quantity}
              </div>

              <div className="mt-7 flex w-full max-w-[420px] gap-3">
                <Button
                  onClick={() => window.print()}
                  className="h-10 flex-1 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
                >
                  <Printer size={16} strokeWidth={1.75} />
                  Print
                </Button>
                <Button
                  variant="outline"
                  onClick={() => downloadQr(saved)}
                  className="h-10 flex-1 gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
                >
                  <Download size={16} strokeWidth={1.75} />
                  Save QR
                </Button>
              </div>

              <button
                onClick={() => setSaved(null)}
                className="mt-5 flex items-center gap-1.5 text-[13px] text-[var(--muted-foreground)] hover:text-[#111111]"
              >
                <FilePlus2 size={15} strokeWidth={1.75} />
                Add another item
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---- Entry form ----
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="New Inventory Entry" subtitle="Record an item for the parish catalog" />
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit("pending");
          }}
          className="mx-auto max-w-[640px] rounded-[6px] border border-[var(--border)] bg-white p-6"
        >
          <div className="space-y-5">
            <div>
              <label className={labelCls}>Item Name</label>
              <Input
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Brass Processional Cross"
                className={fieldCls}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Item Code</label>
                <Input
                  value={form.code}
                  onChange={(e) => set("code", e.target.value)}
                  placeholder="LIT-0000"
                  className={`${fieldCls} font-mono`}
                />
              </div>
              <div>
                <label className={labelCls}>Quantity</label>
                <Input
                  type="number"
                  min={1}
                  value={form.quantity}
                  onChange={(e) => set("quantity", e.target.value)}
                  className={`${fieldCls} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Category */}
              <div>
                <label className={labelCls}>Category</label>
                {addingCategory ? (
                  <div className="flex gap-2">
                    <Input
                      autoFocus
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          confirmCategory();
                        }
                      }}
                      placeholder="New category"
                      className={fieldCls}
                    />
                    <Button
                      type="button"
                      onClick={confirmCategory}
                      className="h-10 shrink-0 rounded-[6px] bg-black px-3 text-white hover:bg-[#222222]"
                    >
                      <Check size={16} strokeWidth={1.75} />
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={form.category}
                    onValueChange={(v) =>
                      v === ADD_NEW ? setAddingCategory(true) : set("category", v)
                    }
                  >
                    <SelectTrigger className={`${fieldCls} w-full`}>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                      <SelectItem value={ADD_NEW}>
                        <span className="flex items-center gap-1.5">
                          <Plus size={14} strokeWidth={1.75} /> Add custom…
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Location */}
              <div>
                <label className={labelCls}>Location</label>
                {addingLocation ? (
                  <div className="flex gap-2">
                    <Input
                      autoFocus
                      value={newLocation}
                      onChange={(e) => setNewLocation(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          confirmLocation();
                        }
                      }}
                      placeholder="New location"
                      className={fieldCls}
                    />
                    <Button
                      type="button"
                      onClick={confirmLocation}
                      className="h-10 shrink-0 rounded-[6px] bg-black px-3 text-white hover:bg-[#222222]"
                    >
                      <Check size={16} strokeWidth={1.75} />
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={form.location}
                    onValueChange={(v) =>
                      v === ADD_NEW ? setAddingLocation(true) : set("location", v)
                    }
                  >
                    <SelectTrigger className={`${fieldCls} w-full`}>
                      <SelectValue placeholder="Select location" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((l) => (
                        <SelectItem key={l} value={l}>
                          {l}
                        </SelectItem>
                      ))}
                      <SelectItem value={ADD_NEW}>
                        <span className="flex items-center gap-1.5">
                          <Plus size={14} strokeWidth={1.75} /> Add custom…
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div>
              <label className={labelCls}>Description</label>
              <Textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Condition, provenance, or notes…"
                rows={3}
                className="rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0"
              />
            </div>

            <div>
              <label className={labelCls}>Photo</label>
              <button
                type="button"
                className="flex w-full flex-col items-center justify-center gap-2 rounded-[6px] border border-dashed border-[var(--border-strong)] bg-white py-8 text-[var(--muted-foreground)] hover:border-black hover:text-[#111111]"
              >
                <ImagePlus size={22} strokeWidth={1.75} />
                <span className="text-[13px]">Click to upload or drag an image here</span>
                <span className="text-[11px]">PNG or JPG, up to 5 MB</span>
              </button>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button
              type="submit"
              className="h-10 flex-1 gap-2 rounded-[6px] bg-black text-white hover:bg-[#222222]"
            >
              <Send size={16} strokeWidth={1.75} />
              Submit for Approval
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => submit("draft")}
              className="h-10 flex-1 gap-2 rounded-[6px] border-[var(--border-strong)] bg-white text-[#111111] hover:bg-[var(--accent)]"
            >
              <Save size={16} strokeWidth={1.75} />
              Save as Draft
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
