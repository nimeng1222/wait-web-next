import { describe, expect, it } from "vitest";

import { TerminalReconnectBudget } from "./terminalPageShared";

describe("TerminalReconnectBudget", () => {
  it("exhausts after three short-lived reconnects", () => {
    const budget = new TerminalReconnectBudget();

    expect(budget.takeNext()).toBe(1);
    expect(budget.takeNext()).toBe(2);
    expect(budget.takeNext()).toBe(3);
    expect(budget.takeNext()).toBeNull();
  });

  it("starts a fresh budget only after an explicit reset", () => {
    const budget = new TerminalReconnectBudget();
    expect(budget.takeNext()).toBe(1);
    expect(budget.takeNext()).toBe(2);

    budget.reset();

    expect(budget.takeNext()).toBe(1);
  });
});
