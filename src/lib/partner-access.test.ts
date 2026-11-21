import { describe, expect, it } from "vitest";
import { canOperatePartner } from "./partner-access";

describe("partner activation", () => {
  it("does not allow a pending partner to operate", () => expect(canOperatePartner(false)).toBe(false));
  it("does not allow a missing approval to operate", () => expect(canOperatePartner(null)).toBe(false));
  it("allows an approved partner to operate", () => expect(canOperatePartner(true)).toBe(true));
});