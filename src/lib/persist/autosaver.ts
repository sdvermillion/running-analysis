export interface Autosaver<T> {
  // Queue `value`; only the latest value within the delay is written.
  schedule(value: T): void;
  // Write any queued value now (for when the page is being hidden).
  flush(): void;
  // Drop any queued value and stop the timer.
  cancel(): void;
}

// Debounced, serialized saving: writes never overlap, and a value queued while
// one is in flight replaces any older queued value.
export function createAutosaver<T>({
  save,
  onSaved,
  onError,
  delayMs = 800,
}: {
  save: (value: T) => Promise<void>;
  onSaved?: () => void;
  onError: (error: unknown) => void;
  delayMs?: number;
}): Autosaver<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { value: T } | null = null;
  let running = false;

  async function drain() {
    if (running) return;
    running = true;
    try {
      while (pending) {
        const { value } = pending;
        pending = null;
        try {
          await save(value);
          // A newer value is already queued; its own result decides the notice.
          if (!pending) onSaved?.();
        } catch (error) {
          onError(error);
        }
      }
    } finally {
      running = false;
    }
  }

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  return {
    schedule(value) {
      pending = { value };
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        void drain();
      }, delayMs);
    },
    flush() {
      clearTimer();
      void drain();
    },
    cancel() {
      clearTimer();
      pending = null;
    },
  };
}
