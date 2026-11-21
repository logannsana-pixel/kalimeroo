import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignupPasswordField({ value, onChange, error }: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="space-y-2">
      <Label htmlFor="password">Mot de passe *</Label>
      <div className="relative">
        <Input id="password" type={visible ? "text" : "password"} autoComplete="new-password"
          value={value} onChange={(event) => onChange(event.target.value)}
          placeholder="6 caractères minimum" className="h-12 rounded-xl pr-12"
          aria-invalid={Boolean(error)} aria-describedby={error ? "password-error" : undefined} />
        <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1 h-10 w-10"
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>
      {error && <p id="password-error" role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}