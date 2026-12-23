import { GpxParseError, parseGpx, type GpxPoint } from "./parseGpx";
import { parseGpxDocument, type GpxDocument } from "./gpxDocument";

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

export interface ReadGpxDocumentResult extends GpxDocument {
  name: string;
}

// Like readGpxFile, but keeps every segment, waypoint and timestamp for the
// editor workspace.
export async function readGpxDocumentFile(file: File): Promise<ReadGpxDocumentResult> {
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new GpxParseError("Couldn't read that file.");
  }
  return { name: file.name.replace(/\.gpx$/i, ""), ...parseGpxDocument(text) };
}

// Fetches a GPX served by this app (a preset route) and parses it the same way.
export async function readGpxDocumentUrl(url: string, name: string): Promise<ReadGpxDocumentResult> {
  let text: string;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    text = await res.text();
  } catch {
    throw new GpxParseError("Couldn't load that route. Check your connection and try again.");
  }
  return { name, ...parseGpxDocument(text) };
}

// Fetches a GPX by URL and reduces it to its points, for importing as an activity.
export async function readGpxPointsUrl(url: string): Promise<GpxPoint[]> {
  let text: string;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    text = await res.text();
  } catch {
    throw new GpxParseError("Couldn't load that activity. The link may have expired; open it again from the challenge.");
  }
  return parseGpx(text);
}
