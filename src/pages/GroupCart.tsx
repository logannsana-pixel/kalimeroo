import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Copy, Lock, Minus, Plus, RefreshCw, Share2, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MenuItemDetailModal } from "@/components/MenuItemDetailModal";
import { LazyImage } from "@/components/LazyImage";
import { useAuth } from "@/hooks/useAuth";
import { useGroupCart } from "@/hooks/useGroupCart";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { groupAction } from "@/services/groupCart";
import { groupCanCheckout, groupCanEdit, groupSubtotal } from "@/lib/group-cart";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Menu = Database["public"]["Tables"]["menu_items"]["Row"];
const money = (value: number) => `${value.toLocaleString("fr-FR")} FCFA`;

export default function GroupCartPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { group, setGroup, loading, error, refresh } = useGroupCart(token ?? null);
  const [busy, setBusy] = useState(false);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [menuError, setMenuError] = useState("");
  const [selected, setSelected] = useState<Menu | null>(null);
  useDocumentTitle("Commande groupée");

  useEffect(() => {
    if (!group?.restaurant_id) return;
    let alive = true;
    supabase.from("menu_items").select("*").eq("restaurant_id", group.restaurant_id).eq("is_available", true).order("category")
      .then(({ data, error: fetchError }) => { if (alive) { setMenus(data ?? []); setMenuError(fetchError ? "Impossible de charger les plats." : ""); } });
    return () => { alive = false; };
  }, [group?.restaurant_id]);

  const act = async (action: "join" | "lock" | "reopen" | "cancel" | "update" | "remove", item?: string, quantity?: number) => {
    if (!token || busy) return;
    setBusy(true);
    try { setGroup(await groupAction({ p_action: action, p_token: token, p_item: item, p_quantity: quantity })); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Action impossible"); }
    finally { setBusy(false); }
  };
  const add = async (menuId: string, quantity: number, options: Database["public"]["Functions"]["group_cart"]["Args"]["p_options"]) => {
    if (!token) return;
    setBusy(true);
    try { setGroup(await groupAction({ p_action: "add", p_token: token, p_menu: menuId, p_quantity: quantity, p_options: options })); toast.success("Ajouté au panier du groupe"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Ajout impossible"); throw e; }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/group/${token}`); toast.success("Lien copié"); }
    catch { toast.error("Copie indisponible. Utilisez le partage WhatsApp."); }
  };
  const share = () => {
    const text = `Rejoins ma commande Kalimero chez ${group?.restaurant.name ?? "notre restaurant"} : ${window.location.origin}/group/${token}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };
  const owner = user?.id === group?.owner_id;
  const expired = group ? Date.parse(group.expires_at) <= Date.now() : false;
  const open = group?.status === "open" && !expired;
  const subtotal = group ? groupSubtotal(group.items) : 0;

  return <div className="min-h-screen bg-background text-foreground pb-8">
    <header className="border-b border-border sticky top-0 z-20 bg-background/95 backdrop-blur">
      <div className="max-w-5xl mx-auto flex items-center gap-3 px-4 py-3">
        <Button size="icon" variant="ghost" aria-label="Retour aux restaurants" onClick={() => navigate("/restaurants")}><ArrowLeft className="h-5 w-5" /></Button>
        <span className="font-semibold">Kalimero · À plusieurs</span>
        {user && group && <Button className="ml-auto" variant="ghost" size="icon" aria-label="Actualiser le groupe" onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button>}
      </div>
    </header>
    {authLoading || loading ? <main className="max-w-5xl mx-auto px-4 py-8 space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-32 w-full" /></main> : !user ?
      <main className="max-w-lg mx-auto px-4 py-16 text-center space-y-5"><Users className="h-12 w-12 text-primary mx-auto" /><h1 className="text-2xl font-bold">Rejoindre la commande</h1><Button onClick={() => navigate(`/auth/customer?returnTo=${encodeURIComponent(`/group/${token}`)}`)}>Se connecter ou créer un compte</Button></main> : !group ?
      <main className="max-w-lg mx-auto px-4 py-16 text-center space-y-5"><Users className="h-12 w-12 text-primary mx-auto" /><h1 className="text-2xl font-bold">Commande groupée</h1><p role="status" className="text-muted-foreground">{error}</p><Button disabled={busy} onClick={() => void act("join")}>Rejoindre le groupe</Button></main> :
      <main className="max-w-5xl mx-auto px-4 py-6">
        <section className="flex items-center gap-4 border-b border-border pb-6 mb-6">
          <LazyImage src={group.restaurant.image_url || "/placeholder.svg"} alt={group.restaurant.name} className="h-20 w-20 rounded-lg shrink-0 object-cover" />
          <div className="min-w-0 flex-1"><h1 className="text-2xl font-bold break-words">{group.restaurant.name}</h1><p className="text-muted-foreground text-sm mt-1">{group.members.length} participant{group.members.length > 1 ? "s" : ""} · {owner ? "Vous organisez" : `Organisé par ${group.members.find(m => m.user_id === group.owner_id)?.display_name ?? "un proche"}`}</p><p className="text-sm mt-2 flex items-center gap-2">{open ? <Users className="h-4 w-4 text-primary" /> : <Lock className="h-4 w-4 text-muted-foreground" />}{expired ? "Lien expiré" : ({ open: "Ajouts ouverts", locked: "Panier fermé · prêt à commander", ordered: "Commande créée", cancelled: "Groupe annulé" })[group.status]}</p></div>
        </section>
        {error && <p role="alert" className="text-destructive mb-4">{error}</p>}
        {open && <div className="flex flex-wrap gap-2 mb-6"><Button variant="outline" onClick={share}><Share2 className="h-4 w-4 mr-2" />Inviter sur WhatsApp</Button><Button variant="ghost" onClick={() => void copy()}><Copy className="h-4 w-4 mr-2" />Copier le lien</Button></div>}
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
          <section className="min-w-0">
            <h2 className="text-lg font-semibold mb-4">Panier commun</h2>
            {group.members.map(member => {
              const items = group.items.filter(item => item.user_id === member.user_id);
              return <div key={member.user_id} className="border-b border-border py-4 first:pt-0">
                <div className="flex items-center justify-between gap-2 mb-3"><h3 className="font-semibold break-words">{member.display_name}{member.user_id === user.id ? " · Vous" : ""}</h3><span className="text-sm whitespace-nowrap">{money(groupSubtotal(items))}</span></div>
                {items.length === 0 && <p className="text-sm text-muted-foreground">Pas encore de plat</p>}
                {items.map(item => <div key={item.id} className="flex gap-3 py-3">
                  <LazyImage src={item.menu_items.image_url || "/placeholder.svg"} alt={item.menu_items.name} className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                  <div className="flex-1 min-w-0"><p className="font-medium break-words">{item.menu_items.name}</p>{item.selected_options.length > 0 && <p className="text-xs text-muted-foreground">{item.selected_options.map(o => o.option_name).join(", ")}</p>}<p className="text-sm mt-1 text-primary">{money(item.menu_items.price * item.quantity)}</p>
                    <div className="flex items-center gap-1 mt-2">
                      <Button size="icon" variant="outline" className="h-8 w-8" aria-label={`Réduire ${item.menu_items.name}`} disabled={busy || !groupCanEdit(group, user.id, item.user_id) || item.quantity <= 1} onClick={() => void act("update", item.id, item.quantity - 1)}><Minus className="h-3 w-3" /></Button>
                      <span className="w-8 text-center text-sm">{item.quantity}</span>
                      <Button size="icon" variant="outline" className="h-8 w-8" aria-label={`Augmenter ${item.menu_items.name}`} disabled={busy || !groupCanEdit(group, user.id, item.user_id) || item.quantity >= 100} onClick={() => void act("update", item.id, item.quantity + 1)}><Plus className="h-3 w-3" /></Button>
                      {groupCanEdit(group, user.id, item.user_id) && <Button size="icon" variant="ghost" className="h-8 w-8 ml-auto text-destructive" aria-label={`Retirer ${item.menu_items.name}`} disabled={busy} onClick={() => void act("remove", item.id)}><Trash2 className="h-4 w-4" /></Button>}
                    </div>
                  </div>
                </div>)}
              </div>;
            })}
            {open && <div className="mt-6"><h2 className="text-lg font-semibold mb-4">Choisir mes plats</h2>{menuError && <p role="alert" className="text-destructive">{menuError}</p>}{menus.length === 0 && !menuError && <p className="text-muted-foreground text-sm">Aucun plat disponible</p>}
              {menus.map(menu => <div key={menu.id} className="flex gap-3 items-center py-4 border-b border-border"><LazyImage src={menu.image_url || "/placeholder.svg"} alt={menu.name} className="h-16 w-16 rounded-lg object-cover shrink-0" /><div className="flex-1 min-w-0"><h3 className="font-medium break-words">{menu.name}</h3><p className="text-sm text-muted-foreground line-clamp-2">{menu.description}</p><p className="text-sm text-primary mt-1">{money(menu.price)}</p></div><Button variant="outline" size="icon" aria-label={`Choisir ${menu.name}`} disabled={busy} onClick={() => setSelected(menu)}><Plus className="h-4 w-4" /></Button></div>)}
            </div>}
          </section>
          <aside className="min-w-0 md:sticky md:top-24 self-start border-t md:border-t-0 md:border-l border-border pt-6 md:pt-0 md:pl-6 space-y-4">
            <h2 className="text-lg font-semibold">Une seule commande</h2>
            <div className="flex justify-between text-sm gap-3"><span>Plats du groupe</span><span className="whitespace-nowrap">{money(subtotal)}</span></div>
            <div className="flex justify-between text-sm gap-3"><span>Livraison unique</span><span className="whitespace-nowrap">{money(group.restaurant.delivery_fee)}</span></div>
            <div className="flex justify-between font-semibold border-t border-border pt-4 gap-3"><span>Total</span><span className="text-primary whitespace-nowrap">{money(subtotal + group.restaurant.delivery_fee)}</span></div>
            {owner && !expired && group.status === "open" && <Button className="w-full" disabled={busy || group.items.length === 0} onClick={() => void act("lock")}><Lock className="h-4 w-4 mr-2" />Fermer les ajouts</Button>}
            {owner && user && groupCanCheckout(group, user.id) && <Button className="w-full" onClick={() => navigate(`/checkout?group=${token}`)}><Check className="h-4 w-4 mr-2" />Passer la commande</Button>}
            {owner && !expired && group.status === "locked" && <Button variant="outline" className="w-full" disabled={busy} onClick={() => void act("reopen")}>Rouvrir les ajouts</Button>}
            {!owner && group.status === "locked" && <p className="text-sm text-muted-foreground">L’organisateur finalise le paiement et l’adresse commune.</p>}
            {group.status === "ordered" && <><p className="text-sm text-muted-foreground">{owner ? "Retrouvez le paiement et le suivi dans vos commandes." : "L’organisateur peut consulter le paiement et le suivi de la commande."}</p>{owner && <Button className="w-full" onClick={() => navigate("/orders")}>Voir mes commandes</Button>}</>}
            {owner && !expired && ["open", "locked"].includes(group.status) && <Button variant="ghost" className="w-full text-destructive" disabled={busy} onClick={() => { if (window.confirm("Annuler le panier pour tous les participants ?")) void act("cancel"); }}><X className="h-4 w-4 mr-2" />Annuler le groupe</Button>}
          </aside>
        </div>
      </main>}
    <MenuItemDetailModal item={selected ? { ...selected, description: selected.description ?? "", image_url: selected.image_url ?? "" } : null} isOpen={Boolean(selected)} onClose={() => setSelected(null)} onAddToCart={add} />
  </div>;
}