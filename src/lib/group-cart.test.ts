import { describe, expect, it } from "vitest";
import { groupCanCheckout, groupCanEdit, groupSubtotal, safeGroupReturn, type GroupCart } from "./group-cart";

const group: GroupCart = {
  id: "00000000-0000-4000-8000-000000000001", token: "00000000-0000-4000-8000-000000000002",
  owner_id: "owner", restaurant_id: "restaurant", status: "open", order_id: null, expires_at: "2099-01-01T00:00:00Z",
  restaurant: { name: "Restaurant", image_url: null, delivery_fee: 1000 }, members: [],
  items: [{ id: "item", user_id: "member", menu_item_id: "menu", quantity: 2, selected_options: [], menu_items: { id: "menu", name: "Plat", image_url: null, restaurant_id: "restaurant", price: 2000 } }],
};
describe("commande groupée", () => {
  it("charges a single delivery fee for the shared order", () => expect(groupSubtotal(group.items) + group.restaurant.delivery_fee).toBe(5000));
  it("allows each participant to edit only their own dishes", () => { expect(groupCanEdit(group, "member", "member")).toBe(true); expect(groupCanEdit(group, "owner", "member")).toBe(false); });
  it("blocks changes after the organizer closes the cart", () => expect(groupCanEdit({ ...group, status: "locked" }, "member", "member")).toBe(false));
  it("allows only the organizer to checkout a locked cart", () => { expect(groupCanCheckout({ ...group, status: "locked" }, "owner")).toBe(true); expect(groupCanCheckout({ ...group, status: "locked" }, "member")).toBe(false); });
  it("does not checkout an open cart", () => expect(groupCanCheckout(group, "owner")).toBe(false));
  it("blocks expired carts", () => expect(groupCanEdit({ ...group, expires_at: "2000-01-01" }, "member", "member")).toBe(false));
  it("preserves the invitation after login but rejects outside redirects", () => { expect(safeGroupReturn(`/group/${group.token}`)).toBe(`/group/${group.token}`); expect(safeGroupReturn("//attacker.example")).toBe("/"); });
});