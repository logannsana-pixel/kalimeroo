import { Clock } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function PartnerActivationNotice({ type, notes }: { type: "restaurant" | "driver"; notes?: string | null }) {
  return (
    <Alert className="mb-4 border-border bg-muted/40">
      <Clock className="h-4 w-4" />
      <AlertTitle>{notes ? "Profil à compléter" : "Profil en attente d’activation"}</AlertTitle>
      <AlertDescription className="whitespace-pre-wrap break-words">
        {notes || (type === "restaurant"
          ? "Votre restaurant n’accepte pas encore de commandes."
          : "Votre compte ne peut pas encore accepter de livraisons.")}
      </AlertDescription>
    </Alert>
  );
}