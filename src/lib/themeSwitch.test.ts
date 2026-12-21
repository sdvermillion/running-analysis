// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { setTheme } from "./theme";
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "./themeScript";

const root = document.documentElement;

beforeEach(() => {
  root.className = "";
  localStorage.clear();
});

describe("theme init script", () => {
  it("defaults to light on a first visit", () => {
    new Function(THEME_INIT_SCRIPT)();
    expect(root.classList.contains("light")).toBe(true);
    expect(root.classList.contains("dark")).toBe(false);
  });

  it("applies a saved dark choice", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "dark");
    new Function(THEME_INIT_SCRIPT)();
    expect(root.classList.contains("dark")).toBe(true);
    expect(root.classList.contains("light")).toBe(false);
  });

  it("ignores junk in storage", () => {
    localStorage.setItem(THEME_STORAGE_KEY, "purple");
    new Function(THEME_INIT_SCRIPT)();
    expect(root.classList.contains("light")).toBe(true);
  });
});

describe("setTheme", () => {
  it("swaps the class and saves the choice", () => {
    root.classList.add("light");
    setTheme("dark");
    expect(root.className).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    setTheme("light");
    expect(root.className).toBe("light");
  });
});
