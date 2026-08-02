import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Smartphone } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import type { Role } from "./data";
import { PasswordInput } from "./PasswordInput";
import { signInWithSupabase } from "../lib/supabaseAuth";
import { BrandMark } from "./BrandMark";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface LoginProps {
  onLogin: (user: { userId: number; role: Role; fullName: string; email: string; accessToken: string }) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const standaloneMedia = window.matchMedia("(display-mode: standalone)");
    const updateInstalledState = () => {
      setIsInstalled(Boolean(standaloneMedia.matches || (window.navigator as Navigator & { standalone?: boolean }).standalone));
    };

    updateInstalledState();

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    standaloneMedia.addEventListener("change", updateInstalledState);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      standaloneMedia.removeEventListener("change", updateInstalledState);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;

    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      setIsInstalled(true);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await signInWithSupabase(username.trim(), password);
      setError(null);
      onLogin({
        userId: user.userId,
        role: user.role as Role,
        fullName: user.fullName,
        email: user.email,
        accessToken: user.accessToken,
      });
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-white px-4">
      <div className="w-[380px] rounded-[6px] border border-[var(--border)] bg-white p-8">
        <div className="flex flex-col items-center text-center">
          <BrandMark size={90} className="h-20 w-20 border border-[var(--border)] bg-white p-1 shadow-sm" />
          <h1 className="mt-5 text-[20px] font-semibold text-[#111111]" >
           Hearts of Jesus and Mary Parish Inventory System
          </h1>
          <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
            Powered by Commission on Social Communication
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <label className="eyebrow" htmlFor="username">Username</label>
            <Input
              id="username"
              type="text"
              value={username}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setUsername(e.target.value)}
              className="h-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0"
              placeholder="Username"
              required
            />
          </div>

          <PasswordInput
            id="password"
            label="Password"
            value={password}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
            placeholder="Password"
            required
          />

          {error ? (
            <div className="rounded-[6px] border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
              {error}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={loading}
            className="h-10 w-full rounded-[6px] bg-black text-white hover:bg-[#222222] disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <div className="mt-6 rounded-[6px] border border-dashed border-[var(--border)] bg-[#fafafa] p-4 text-center">
          <p className="text-[12px] uppercase tracking-[0.18em] text-[var(--muted-foreground)]">
            Download app
          </p>
          <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
            Install HJMP Inventory for a faster, app-like experience on mobile and desktop.
          </p>

          {isInstalled ? (
            <div className="mt-3 inline-flex items-center gap-2 rounded-[6px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-700">
              <BrandMark size={18} className="h-[18px] w-[18px] border border-emerald-200 bg-white p-[1px]" />
              Installed on this device
            </div>
          ) : installPrompt ? (
            <Button
              type="button"
              onClick={() => void handleInstall()}
              className="mt-3 h-10 w-full gap-2 rounded-[6px] bg-[#111111] text-white hover:bg-[#222222]"
            >
              <BrandMark size={18} className="h-[18px] w-[18px] border border-white/20 bg-white p-[1px]" />
              Download app
            </Button>
          ) : (
            <div className="mt-3 rounded-[6px] border border-[var(--border)] bg-white px-3 py-2 text-[12px] text-[var(--muted-foreground)]">
              If your browser does not show an install prompt, use the browser menu to add this site to your home screen or desktop.
            </div>
          )}

          {!installPrompt && !isInstalled ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
              <Smartphone size={12} />
              Supported browsers will show the native install prompt after the page loads.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
