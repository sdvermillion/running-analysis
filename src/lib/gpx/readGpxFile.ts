import { GpxParseError, parseGpx, type GpxPoint } from "./parseGpx";

export interface ReadGpxResult {
  // File name without its .gpx extension.
  name: string;
  points: GpxPoint[];
}

// Reads and parses a user-picked GPX file. Rejects with a GpxParseError whose
// message is safe to show; anything else becomes a generic read error.
export async function readGpxFile(file: File): Promise<ReadGpxResult> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new GpxParseError("Couldn't read that file.");
  }
  return { name: file.name.replace(/\.gpx$/i, ""), points: parseGpx(text) };
}

export function gpxErrorMessage(err: unknown): string {
  return err instanceof GpxParseError ? err.message : "Couldn't read that file.";
}
