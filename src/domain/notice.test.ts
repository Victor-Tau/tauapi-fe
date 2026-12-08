import { describe, expect, it } from "vitest";

import { noticeFingerprint, shouldShowNotice } from "./notice";

describe("notice", () => {
  it("never shows an empty or blank notice", () => {
    expect(shouldShowNotice("", null)).toBe(false);
    expect(shouldShowNotice("  \n", null)).toBe(false);
  });

  it("shows an unseen notice", () => {
    expect(shouldShowNotice("维护通知", null)).toBe(true);
  });

  it("hides a dismissed notice until its content changes", () => {
    const seen = noticeFingerprint("维护通知");
    expect(shouldShowNotice("维护通知", seen)).toBe(false);
    expect(shouldShowNotice("  维护通知\n", seen)).toBe(false);
    expect(shouldShowNotice("维护通知（更新）", seen)).toBe(true);
  });
});
