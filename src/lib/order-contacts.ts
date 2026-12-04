import { supabase } from "@/integrations/supabase/client";

/** Names/phones of people who share an order or conversation with the signed-in user. */
export async function fetchOrderContacts(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter((i): i is string => !!i))];
  if (unique.length === 0) return { data: [] as ContactRow[] };
  const { data, error } = await supabase.rpc("get_order_contacts", { p_ids: unique });
  return { data: (data || []) as ContactRow[], error };
}
export type ContactRow = { id: string; full_name: string | null; phone: string | null; latitude: number | null; longitude: number | null; driver_rating: number | null };
