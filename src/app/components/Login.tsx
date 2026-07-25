import { useState } from "react";
import { Church } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ROLE_LABELS, type Role } from "./data";

interface LoginProps {
  onLogin: (role: Role) => void;
}

const DEMO_ROLES: Role[] = ["admin", "approver", "user"];

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState("d.cruz@parish.org");
  const [password, setPassword] = useState("parish");
  const [role, setRole] = useState<Role>("admin");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin(role);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-white px-4">
      <div className="w-[380px] rounded-[6px] border border-[var(--border)] bg-white p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-[6px] bg-black">
            <Church size={22} strokeWidth={1.75} className="text-white" />
          </div>
          <h1 className="mt-5 text-[20px] font-semibold text-[#111111]">
            Parish Inventory
          </h1>
          <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
            Diocesan Catalog & Ledger
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <label className="eyebrow" htmlFor="email">Email</label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="eyebrow" htmlFor="password">Password</label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="eyebrow">Sign in as (demo)</label>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={[
                    "rounded-[6px] border px-2 py-2 text-[12px] transition-colors",
                    role === r
                      ? "border-black bg-black text-white"
                      : "border-[var(--border)] bg-white text-[#111111] hover:border-[var(--border-strong)]",
                  ].join(" ")}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <Button
            type="submit"
            className="h-10 w-full rounded-[6px] bg-black text-white hover:bg-[#222222]"
          >
            Sign in
          </Button>
        </form>

        <p className="mt-6 text-center text-[12px] text-[var(--muted-foreground)]">
          Accounts are created by the parish administrator.
        </p>
      </div>
    </div>
  );
}
