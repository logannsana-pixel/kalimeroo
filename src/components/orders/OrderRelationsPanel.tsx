import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { KeyRound, AlertTriangle, Clock } from "lucide-react";

const ISSUES = ["Plat manquant", "Plat endommagé ou renversé", "Mauvaise commande", "Retard important", "Autre"];

interface Props { orderId: string; userId: string; status: string; prepDelay?: number | null; unreachableAt?: string | null; }

export const OrderRelationsPanel = ({ orderId, userId, status, prepDelay, unreachableAt }: Props) => {
  const [code, setCode] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [issue, setIssue] = useState(ISSUES[0]);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const active = !["delivered", "cancelled"].includes(status);

  useEffect(() => {
    if (!active) return;
    supabase.from("order_delivery_codes").select("code").eq("order_id", orderId).maybeSingle()
      .then(({ data }) => setCode(data?.code ?? null));
  }, [orderId, active]);

  const send = async () => {
    setSending(true);
    const { error } = await supabase.from("support_tickets").insert({
      user_id: userId, order_id: orderId, subject: issue, description: details.trim() || issue,
      category: "order_issue", priority: "high", user_type: "customer",
    });
    setSending(false);
    if (error) { toast.error("Envoi impossible, réessayez."); return; }
    toast.success("Signalement envoyé. L'équipe Kalimero vous recontacte rapidement.");
    setOpen(false); setDetails("");
  };

  return (
    <div className="space-y-3">
      {active && code && (
        <div className="rounded-2xl border-2 border-primary/40 bg-primary/5 p-4 text-center">
          <p className="text-xs text-muted-foreground flex items-center justify-center gap-1"><KeyRound className="w-3 h-3" /> Code de livraison</p>
          <p className="text-3xl font-bold tracking-[0.4em] text-primary">{code}</p>
          <p className="text-xs text-muted-foreground">Donnez ce code au livreur seulement quand vous avez votre sac.</p>
        </div>
      )}
      {active && !!prepDelay && prepDelay > 0 && (
        <p className="text-sm flex items-center gap-2 text-muted-foreground"><Clock className="w-4 h-4" /> Le restaurant annonce environ {prepDelay} min de retard.</p>
      )}
      {active && unreachableAt && (
        <p className="text-sm flex items-center gap-2 text-destructive"><AlertTriangle className="w-4 h-4" /> Votre livreur est arrivé et vous attend. Rappelez-le vite !</p>
      )}
      <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setOpen(true)}>
        <AlertTriangle className="w-4 h-4 mr-2" /> Signaler un souci
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Quel est le problème ?</DialogTitle></DialogHeader>
          <div className="flex flex-wrap gap-2">
            {ISSUES.map((i) => (
              <Button key={i} size="sm" variant={issue === i ? "default" : "outline"} className="rounded-full" onClick={() => setIssue(i)}>{i}</Button>
            ))}
          </div>
          <Textarea maxLength={1000} placeholder="Expliquez en quelques mots (facultatif)" value={details} onChange={(e) => setDetails(e.target.value)} />
          <Button className="w-full" disabled={sending} onClick={send}>{sending ? "Envoi..." : "Envoyer"}</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
};
