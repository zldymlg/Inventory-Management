// Shared types and static option lists for the Parish Inventory System.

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
  photoDataUrl?: string;
  photoUrl?: string;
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

export function normalizeRoleForBackend(role: Role | string) {
  return role === "user" ? "contributor" : role;
}

export function normalizeRoleForUi(role: string | Role) {
  return role === "contributor" ? "user" : (role as Role);
}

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
