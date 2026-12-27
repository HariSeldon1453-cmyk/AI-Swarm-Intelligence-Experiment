import { describe, expect, it } from "vitest";
import { CHEAP_SYSTEM } from "@/protocol/prompts";

describe("cheap-layer prompt templates", () => {
  it("uses <atom> placeholders on the contradiction line instead of bare :val", () => {
    const contra = CHEAP_SYSTEM.split("\n").find((line) => line.startsWith("^ "));
    expect(contra).toBeDefined();
    expect(contra).toContain("a=$n:<atom>");
    expect(contra).toContain("b=$m:<atom>");
    expect(contra).not.toMatch(/\$n:val\b/);
    expect(contra).not.toMatch(/\$m:val\b/);
    expect(contra).not.toMatch(/:val\b/);
  });
});
