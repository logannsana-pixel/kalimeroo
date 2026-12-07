import { z } from "zod";

const option = z.object({ option_id: z.string().uuid(), option_name: z.string(), option_group_name: z.string(), price_modifier: z.number() });
export const groupCartSchema = z.object({
  id: z.string().uuid(), token: z.string().uuid(), owner_id: z.string().uuid(), restaurant_id: z.string().uuid(),
  status: z.enum(["open", "locked", "ordered", "cancelled"]), order_id: z.string().uuid().nullable(), expires_at: z.string(),
  restaurant: z.object({ name: z.string(), image_url: z.string().nullable(), delivery_fee: z.number() }),
  members: z.array(z.object({ user_id: z.string().uuid(), display_name: z.string() })),
  items: z.array(z.object({ id: z.string().uuid(), user_id: z.string().uuid(), menu_item_id: z.string().uuid(), quantity: z.number().int().min(1).max(100),
    selected_options: z.array(option), menu_items: z.object({ id: z.string().uuid(), name: z.string(), image_url: z.string().nullable(), restaurant_id: z.string().uuid(), price: z.number() }) })),
});
export type GroupCart = z.infer<typeof groupCartSchema>;
export const groupSubtotal = (items: GroupCart["items"]) => items.reduce((sum, item) => sum + item.menu_items.price * item.quantity, 0);
export const groupCanEdit = (group: GroupCart, userId: string, itemUserId: string, now = Date.now()) =>
  group.status === "open" && Date.parse(group.expires_at) > now && userId === itemUserId;
export const groupCanCheckout = (group: GroupCart, userId: string, now = Date.now()) =>
  group.status === "locked" && group.owner_id === userId && group.items.length > 0 && Date.parse(group.expires_at) > now;
export const safeGroupReturn = (path: string | null) =>
  path && /^\/(group|restaurant)\/[0-9a-f-]{36}$/i.test(path) ? path : "/";