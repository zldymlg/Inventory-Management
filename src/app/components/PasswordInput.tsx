import { useState, type ChangeEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "./ui/input";

interface PasswordInputProps extends React.ComponentProps<"input"> {
  label: string;
  id: string;
}

export function PasswordInput({ label, id, className, onChange, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange?.(event);
  };

  return (
    <div className="space-y-1.5">
      <label className="eyebrow" htmlFor={id}>{label}</label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          className={["h-10 pr-10 rounded-[6px] border-[var(--border)] focus-visible:border-black focus-visible:ring-0", className || ""].join(" ").trim()}
          onChange={handleChange}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-[var(--muted-foreground)] hover:text-[#111111]"
        >
          {visible ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
        </button>
      </div>
    </div>
  );
}