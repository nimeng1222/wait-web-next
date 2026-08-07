import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { ResponsiveDialog } from "./ResponsiveDialog";

// review-2026-07-27 low
//
// 焦点陷阱的回归护栏。此前 Shift+Tab 在焦点停在**对话框容器本身**时会逃出陷阱：
// 容器既不是 first 也不是 last，而 contains() 对自身返回 true（inside 也成立），
// 于是两个环绕分支都不触发，浏览器把焦点交还给背景页面。
//
// 容器会接住焦点是很日常的：点了标题、点了内部空白处，或者对话框打开时没有可聚焦
// 元素（组件此时显式 root.focus()）。

function renderDialog(onClose = vi.fn()) {
  const utils = render(
    <ResponsiveDialog open onClose={onClose} aria-label="test dialog">
      <button type="button">first</button>
      <button type="button">middle</button>
      <button type="button">last</button>
    </ResponsiveDialog>,
  );
  const dialog = screen.getByRole("dialog");
  return { ...utils, dialog, onClose };
}

describe("ResponsiveDialog focus trap", () => {
  it("moves focus to the last item on Shift+Tab from the dialog container itself", () => {
    const { dialog } = renderDialog();

    // 模拟"点了标题/空白处"：焦点落在容器上。
    dialog.focus();
    expect(document.activeElement).toBe(dialog);

    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "last" }));
  });

  it("moves focus to the first item on Tab from the dialog container itself", () => {
    const { dialog } = renderDialog();
    dialog.focus();

    fireEvent.keyDown(window, { key: "Tab" });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "first" }));
  });

  it("wraps from the last item forward to the first", () => {
    renderDialog();
    const last = screen.getByRole("button", { name: "last" });
    last.focus();

    fireEvent.keyDown(window, { key: "Tab" });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "first" }));
  });

  it("wraps from the first item backward to the last", () => {
    renderDialog();
    const first = screen.getByRole("button", { name: "first" });
    first.focus();

    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "last" }));
  });

  it("leaves interior Tab moves to the browser", () => {
    renderDialog();
    const middle = screen.getByRole("button", { name: "middle" });
    middle.focus();

    // 中间元素的 Tab 不该被拦截：浏览器自己会移到下一个，jsdom 不实现该行为，
    // 所以这里断言的是"组件没有把焦点抢走"。
    fireEvent.keyDown(window, { key: "Tab" });

    expect(document.activeElement).toBe(middle);
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    renderDialog(onClose);

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
