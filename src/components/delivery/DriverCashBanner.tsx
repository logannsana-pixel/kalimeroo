import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Wallet } from "lucide-react";

export const DriverCashBanner = () => {
  const [cash, setCash] = useState<{ cash_in_hand: number; cash_cap: number } | null>(null);
  useEffect(() => {
    supabase.rpc("driver_cash_status").then(({ data }) => {
      if (data && data[0]) setCash({ cash_in_hand: Number(data[0].cash_in_hand), cash_cap: Number(data[0].cash_cap) });
    });
  }, []);
  if (!cash) return null;
  const blocked = cash.cash_in_hand >= cash.cash_cap;
  return (
    <Card className={blocked ? "border-destructive" : ""}>
      <CardContent className="p-4 space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-2 font-medium"><Wallet className="w-4 h-4" /> Espèces en main</span>
          <span className="font-bold">{cash.cash_in_hand.toLocaleString("fr-FR")} / {cash.cash_cap.toLocaleString("fr-FR")} FCFA</span>
        </div>
        <Progress value={Math.min(100, (cash.cash_in_hand / Math.max(1, cash.cash_cap)) * 100)} />
        {blocked && <p className="text-xs text-destructive">Plafond atteint : reversez vos encaissements à Kalimero pour reprendre des courses.</p>}
      </CardContent>
    </Card>
  );
};
