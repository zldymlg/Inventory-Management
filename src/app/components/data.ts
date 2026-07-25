// Shared types and mock data for the Parish Inventory System.

export type Role = "admin" | "approver" | "user";

export type ItemStatus = "draft" | "pending" | "approved" | "rejected";

export type UserStatus = "active" | "pending" | "disabled";

export interface InventoryItem {
  id: string;
  name: string;
  code: string;
  category: string;
  quantity: number;
  location: string;
  status: ItemStatus;
  submittedBy: string;
  submittedAt: string;
  notes?: string;
  description?: string;
}

export interface ParishUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
}

export interface NavKey {
  key: string;
  label: string;
  roles: Role[];
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  approver: "Approver",
  user: "Contributor",
};

export const CATEGORIES = [
  "Liturgical",
  "Furniture",
  "Vestments",
  "Audio / Visual",
  "Books & Records",
  "Sacred Vessels",
  "Maintenance",
];

export const LOCATIONS = [
  "Main Sanctuary",
  "Sacristy",
  "Parish Office",
  "Fellowship Hall",
  "Storage Room A",
  "Bell Tower",
];

export const INITIAL_ITEMS: InventoryItem[] = [
  {
    id: "itm-1001",
    name: "Brass Processional Cross",
    code: "LIT-0421",
    category: "Liturgical",
    quantity: 2,
    location: "Sacristy",
    status: "approved",
    submittedBy: "M. Alvarez",
    submittedAt: "2026-07-12",
    description: "Antique brass processional cross with wooden staff.",
    notes: "Verified against 2025 inventory.",
  },
  {
    id: "itm-1002",
    name: "Oak Kneeler Set",
    code: "FUR-0188",
    category: "Furniture",
    quantity: 24,
    location: "Main Sanctuary",
    status: "pending",
    submittedBy: "J. Okoye",
    submittedAt: "2026-07-20",
    description: "Padded oak kneelers, front six pews.",
  },
  {
    id: "itm-1003",
    name: "Advent Chasuble (Violet)",
    code: "VES-0053",
    category: "Vestments",
    quantity: 3,
    location: "Sacristy",
    status: "pending",
    submittedBy: "M. Alvarez",
    submittedAt: "2026-07-21",
    description: "Violet chasuble set for Advent season.",
  },
  {
    id: "itm-1004",
    name: "Wireless Lectern Microphone",
    code: "AV-0310",
    category: "Audio / Visual",
    quantity: 4,
    location: "Parish Office",
    status: "draft",
    submittedBy: "You",
    submittedAt: "2026-07-24",
    description: "Handheld and lavalier wireless mics.",
  },
  {
    id: "itm-1005",
    name: "Baptismal Records Ledger",
    code: "BKR-0007",
    category: "Books & Records",
    quantity: 1,
    location: "Parish Office",
    status: "approved",
    submittedBy: "P. Nguyen",
    submittedAt: "2026-06-30",
    description: "Bound baptismal register, current volume.",
    notes: "Stored in fireproof cabinet.",
  },
  {
    id: "itm-1006",
    name: "Silver Communion Chalice",
    code: "SV-0142",
    category: "Sacred Vessels",
    quantity: 6,
    location: "Sacristy",
    status: "rejected",
    submittedBy: "J. Okoye",
    submittedAt: "2026-07-18",
    description: "Set of silver-plated chalices.",
    notes: "Count mismatch — two chalices out for repair. Resubmit with updated quantity.",
  },
  {
    id: "itm-1007",
    name: "Folding Banquet Tables",
    code: "FUR-0201",
    category: "Furniture",
    quantity: 18,
    location: "Fellowship Hall",
    status: "approved",
    submittedBy: "P. Nguyen",
    submittedAt: "2026-07-05",
    description: "6ft folding tables for events.",
  },
  {
    id: "itm-1008",
    name: "Paschal Candle Stand",
    code: "LIT-0433",
    category: "Liturgical",
    quantity: 1,
    location: "Main Sanctuary",
    status: "pending",
    submittedBy: "M. Alvarez",
    submittedAt: "2026-07-23",
    description: "Wrought-iron Paschal candle stand.",
  },
];

export const INITIAL_USERS: ParishUser[] = [
  { id: "u-1", name: "Father Daniel Cruz", email: "d.cruz@parish.org", role: "admin", status: "active" },
  { id: "u-2", name: "Maria Alvarez", email: "m.alvarez@parish.org", role: "approver", status: "active" },
  { id: "u-3", name: "Joseph Okoye", email: "j.okoye@parish.org", role: "user", status: "active" },
  { id: "u-4", name: "Priya Nguyen", email: "p.nguyen@parish.org", role: "user", status: "active" },
  { id: "u-5", name: "Thomas Reilly", email: "t.reilly@parish.org", role: "user", status: "pending" },
  { id: "u-6", name: "Grace Bianchi", email: "g.bianchi@parish.org", role: "approver", status: "disabled" },
];
