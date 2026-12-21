import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosaver } from "./autosaver";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createAutosaver", () => {
  it("debounces: only the latest value within the delay is saved", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const saver = createAutosaver<number>({
      save,
      onError: vi.fn(),
      delayMs: 500,
    });
    saver.schedule(1);
    await vi.advanceTimersByTimeAsync(300);
    saver.schedule(2);
    await vi.advanceTimersByTimeAsync(300);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(2);
  });

  it("never overlaps writes and saves the newest value queued meanwhile", async () => {
    let release!: () => void;
    const save = vi
      .fn<(v: number) => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((r) => (release = r)))
      .mockResolvedValue(undefined);
    const saver = createAutosaver<number>({
      save,
      onError: vi.fn(),
      delayMs: 100,
    });
    saver.schedule(1);
    await vi.advanceTimersByTimeAsync(100);
    saver.schedule(2);
    saver.schedule(3);
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledTimes(1);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(save.mock.calls.map(([v]) => v)).toEqual([1, 3]);
  });

  it("reports a failed save and keeps working, clearing on the next success", async () => {
    const onError = vi.fn();
    const onSaved = vi.fn();
    const save = vi.fn().mockRejectedValueOnce(new Error("quota")).mockResolvedValue(undefined);
    const saver = createAutosaver<number>({
      save,
      onError,
      onSaved,
      delayMs: 100,
    });
    saver.schedule(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
    saver.schedule(2);
    await vi.advanceTimersByTimeAsync(100);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("flush writes immediately; cancel drops the queued value", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const saver = createAutosaver<number>({
      save,
      onError: vi.fn(),
      delayMs: 1000,
    });
    saver.schedule(1);
    saver.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledWith(1);
    saver.schedule(2);
    saver.cancel();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
