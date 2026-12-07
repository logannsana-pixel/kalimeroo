import { supabase } from "@/integrations/supabase/client";
import { groupCartSchema } from "@/lib/group-cart";
import type { Database } from "@/integrations/supabase/types";

type GroupArgs = Database["public"]["Functions"]["group_cart"]["Args"];
export async function groupAction(args: GroupArgs) {
  const { data, error } = await supabase.rpc("group_cart", args);
  if (error) throw new Error(error.message);
  return groupCartSchema.parse(data);
}