import { describe, expect, it } from "vitest";
import { formatIndianPhone, isPrefixOnly, isValidIndianPhone, nationalDigits } from "@/lib/utils/phone";

describe("phone helpers", () => {
  it("adds +91 and groups 5+5", () => {
    expect(formatIndianPhone("9876543210")).toBe("+91 98765 43210");
    expect(formatIndianPhone("98765")).toBe("+91 98765");
    expect(formatIndianPhone("9")).toBe("+91 9");
  });
  it("keeps the prefix while empty", () => {
    expect(formatIndianPhone("")).toBe("+91 ");
    expect(formatIndianPhone("+91")).toBe("+91 ");
    expect(isPrefixOnly("+91 ")).toBe(true);
  });
  it("normalises pasted variants", () => {
    expect(formatIndianPhone("+919876543210")).toBe("+91 98765 43210");
    expect(formatIndianPhone("919876543210")).toBe("+91 98765 43210");
    expect(formatIndianPhone("09876543210")).toBe("+91 98765 43210");
    expect(formatIndianPhone("+91 98765-43210")).toBe("+91 98765 43210");
  });
  it("caps at 10 digits", () => {
    expect(nationalDigits("98765432109999")).toBe("9876543210");
  });
  it("validates", () => {
    expect(isValidIndianPhone("+91 98765 43210")).toBe(true);
    expect(isValidIndianPhone("+91 98765 4321")).toBe(false);
    expect(isValidIndianPhone("")).toBe(false);
  });
});
