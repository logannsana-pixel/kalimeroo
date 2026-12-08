import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { PhoneOff } from "lucide-react";

interface Props {
  orderId: string | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}

export const DeliveryCodeDialog = ({ orderId, onOpenChange, onDone }: Props) => {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!orderId || code.length !== 4) return;
    setLoading(true);
    const { data, error } = await supabase.rpc("complete_delivery", { p_order: orderId, p_code: code });
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    if (!data) { toast.error("Code incorrect. Demandez au client le code affiché dans sa commande."); return; }
    toast.success("Livraison terminée ! 🎉");
    setCode("");
    onDone();
  };

  const unreachable = async () => {
    if (!orderId) return;
    const { error } = await supabase.rpc("mark_customer_unreachable", { p_order: orderId });
    if (error) toast.error(error.message);
    else toast.success("Client prévenu. Attendez 8 minutes, puis contactez le support si personne ne vient.");
  };

  return (
    <Dialog open={!!orderId} onOpenChange={(o) => { if (!o) setCode(""); onOpenChange(o); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Code de livraison</DialogTitle>
          <DialogDescription>Demandez au client son code à 4 chiffres en lui remettant le sac.</DialogDescription>
        </DialogHeader>
        <Input
          inputMode="numeric"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          placeholder="0000"
          className="text-center text-3xl tracking-[0.5em] h-16 font-bold"
          autoFocus
        />
        <Button className="w-full h-12" disabled={code.length !== 4 || loading} onClick={submit}>
          {loading ? "Vérification..." : "Valider la livraison"}
        </Button>
        <Button variant="outline" className="w-full" onClick={unreachable}>
          <PhoneOff className="w-4 h-4 mr-2" /> Client injoignable
        </Button>
      </DialogContent>
    </Dialog>
  );
};
