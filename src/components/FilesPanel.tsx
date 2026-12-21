"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import { AdventurizerLogo } from "@/components/BrandFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGpxFilesPicker } from "@/components/useGpxFilesPicker";
import { FILE_COLORS, type WorkspaceAction } from "@/lib/doc/workspace";
import { filePoints, type GpxFile } from "@/lib/doc/types";
import { downloadGpx } from "@/lib/gpx/serializeGpx";
import { cn } from "@/lib/utils";

export interface FilesPanelProps {
  files: GpxFile[];
  activeId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  dispatch: React.Dispatch<WorkspaceAction>;
}

function FileName({ file, dispatch }: { file: GpxFile; dispatch: React.Dispatch<WorkspaceAction> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null) dispatch({ type: "rename", id: file.id, name: draft });
    setDraft(null);
  };

  if (draft === null) {
    return (
      <>
        <span className="min-w-0 flex-1 truncate text-sm" title={file.name}>
          {file.name}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Rename ${file.name}`}
          onClick={(e) => {
            e.stopPropagation();
            setDraft(file.name);
          }}
        >
          <Pencil />
        </Button>
      </>
    );
  }
  return (
    <Input
      autoFocus
      aria-label="File name"
      value={draft}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      className="h-6 min-w-0 flex-1 text-base sm:text-sm"
    />
  );
}

// Left-hand file list: choose which file is the active (analysed, edited) one,
// toggle visibility, rename, recolor, reorder, duplicate, export and delete.
export default function FilesPanel({ files, activeId, canUndo, canRedo, dispatch }: FilesPanelProps) {
  const [open, setOpen] = useState(() => window.matchMedia("(min-width: 640px)").matches);
  const picker = useGpxFilesPicker((added) => dispatch({ type: "add", files: added }), () => files.length);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={cn(
        "bg-card/95 text-card-foreground absolute top-3 left-3 z-10 flex max-h-[calc(100%-1.5rem)] w-64 flex-col rounded-xl border shadow-md backdrop-blur",
        dragging && "ring-primary ring-2",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files?.length) picker.load(e.dataTransfer.files);
      }}
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2">
        <AdventurizerLogo className="h-5" />
        <span className="font-display text-sm font-bold tracking-wide uppercase">
          Route<span className="text-primary">Lab</span>
        </span>
      </div>
      <div className="flex items-center gap-1 p-1.5">
        <Button
          variant="ghost"
          size="sm"
          className="flex-1 justify-start font-semibold"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <ChevronUp /> : <ChevronDown />}
          Files ({files.length})
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!canUndo} onClick={() => dispatch({ type: "undo" })}>
          <Undo2 />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!canRedo} onClick={() => dispatch({ type: "redo" })}>
          <Redo2 />
        </Button>
      </div>

      {open && (
        <>
          <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto border-t p-1.5">
            {files.map((file, i) => {
              const active = file.id === activeId;
              return (
                <li
                  key={file.id}
                  className={cn("rounded-lg border border-transparent", active && "bg-accent border-border")}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-current={active}
                    className="flex cursor-pointer items-center gap-1 px-1.5 py-1"
                    onClick={() => dispatch({ type: "setActive", id: file.id })}
                    onKeyDown={(e) => {
                      if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        dispatch({ type: "setActive", id: file.id });
                      }
                    }}
                  >
                    <button
                      type="button"
                      aria-label={`Change color of ${file.name}`}
                      className="size-3.5 shrink-0 rounded-full border border-white/70 shadow-sm"
                      style={{ backgroundColor: file.color }}
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = FILE_COLORS[(FILE_COLORS.indexOf(file.color) + 1) % FILE_COLORS.length];
                        dispatch({ type: "setColor", id: file.id, color: next });
                      }}
                    />
                    <FileName file={file} dispatch={dispatch} />
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={file.visible ? `Hide ${file.name}` : `Show ${file.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatch({ type: "setVisible", id: file.id, visible: !file.visible });
                      }}
                    >
                      {file.visible ? <Eye /> : <EyeOff />}
                    </Button>
                  </div>
                  {active && (
                    <div className="flex items-center gap-0.5 px-1.5 pb-1">
                      <span className="text-muted-foreground mr-auto text-xs">
                        {filePoints(file).length.toLocaleString()} pts
                        {file.waypoints.length > 0 && ` · ${file.waypoints.length} wpt`}
                      </span>
                      <Button variant="ghost" size="icon-xs" aria-label="Move up" disabled={i === 0} onClick={() => dispatch({ type: "move", id: file.id, toIndex: i - 1 })}>
                        <ChevronUp />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label="Move down" disabled={i === files.length - 1} onClick={() => dispatch({ type: "move", id: file.id, toIndex: i + 1 })}>
                        <ChevronDown />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label="Duplicate" onClick={() => dispatch({ type: "duplicate", id: file.id, newId: crypto.randomUUID() })}>
                        <Copy />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label="Export GPX" onClick={() => downloadGpx(file)}>
                        <Download />
                      </Button>
                      <Button variant="ghost" size="icon-xs" aria-label="Delete" onClick={() => dispatch({ type: "remove", id: file.id })}>
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="border-t p-1.5">
            {picker.input}
            <Button variant="outline" size="sm" className="w-full" onClick={picker.open}>
              <FolderOpen />
              Open GPX files
            </Button>
            {picker.error && <p className="text-destructive mt-1.5 text-xs">{picker.error}</p>}
          </div>
        </>
      )}
    </div>
  );
}
