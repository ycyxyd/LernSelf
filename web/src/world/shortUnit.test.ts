import { describe, expect, it } from "vitest";
import { shortUnit } from "./WorldHome";

describe("shortUnit", () => {
  it("kürzt Einheiten aus cn-math-taxonomy", () => expect(shortUnit("五年级上册 第1单元 观察简单组合体")).toBe("观察简单组合体"));
  it("lässt andere Namen stehen", () => expect(shortUnit("Brüche")).toBe("Brüche"));
});
