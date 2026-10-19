"use client";

import { useRef, useState } from "react";
import { FILE_COLORS } from "@/lib/doc/workspace";
import type { GpxFile } from "@/lib/doc/types";
import { gpxErrorMessage, readGpxDocumentFile } from "@/lib/gpx/readGpxFile";

// Opens a native multi-file picker (or takes dropped files) and hands up the
// parsed GPX files. A bad file doesn't block the good ones: its error is
// reported alongside the files that did load.
export function useGpxFilesPicker(onFiles: (files: GpxFile[]) => void, existingCount: () => number) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (list: FileList | File[]) => {
    const loaded: GpxFile[] = [];
    const errors: string[] = [];
    for (const file of Array.from(list)) {
      try {
        const doc = await readGpxDocumentFile(file);
        loaded.push({
          id: crypto.randomUUID(),
          color: FILE_COLORS[(existingCount() + loaded.length) % FILE_COLORS.length],
          visible: true,
          ...doc,
        });
      } catch (err) {
        errors.push(list.length > 1 ? `${file.name}: ${gpxErrorMessage(err)}` : gpxErrorMessage(err));
      }
    }
    if (loaded.length > 0) onFiles(loaded);
    setError(errors.length > 0 ? errors.join(" ") : null);
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept=".gpx"
      multiple
      className="hidden"
      onChange={(e) => {
        if (e.target.files?.length) load(e.target.files);
        e.target.value = "";
      }}
    />
  );

  return { input, error, open: () => inputRef.current?.click(), load, clearError: () => setError(null) };
}
