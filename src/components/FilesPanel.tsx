"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Copy, Download, Eye, EyeOff, FolderOpen, Pencil, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGpxFilesPicker } from "@/components/useGpxFilesPicker";
import { FILE_COLORS, type WorkspaceAction } from "@/lib/doc/workspace";
import { filePoints, type GpxFile } from "@/lib/doc/types";
import { formatDistance, type Unit } from "@/lib/format";
import { downloadGpx } from "@/lib/gpx/serializeGpx";
import { cn } from "@/lib/utils";

export interface FilesPanelProps {
  files: GpxFile[];
  activeId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  dispatch: React.Dispatch<WorkspaceAction>;
  // Length of the active (reference) file.
  totalKm: number;
  unit: Unit;
  // The "Import route" control, rendered as the panel's primary action.
  importControl?: React.ReactNode;
  // The imported routes (rename, reorder, remove), listed under the files.
  importedList?: React.ReactNode;
}

function RenameInput({
  file,
  dispatch,
  onDone,
}: {
  file: GpxFile;
  dispatch: React.Dispatch<WorkspaceAction>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(file.name);
  const commit = () => {
    dispatch({ type: "rename", id: file.id, name: draft });
    onDone();
  };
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
        if (e.key === "Escape") onDone();
      }}
      className="h-7 min-w-0 flex-1 text-base sm:text-sm"
    />
  );
}

// The Files card's content: choose the active (analysed, edited) file, toggle
// visibility, rename, recolor, reorder, duplicate, export and delete, and
// import routes to compare. Rendered in a floating card on larger screens and
// in the top bar's Files popover on phones.
export function FilesPanelBody({ files, activeId, canUndo, canRedo, dispatch, totalKm, unit, importControl, importedList }: FilesPanelProps) {
  const picker = useGpxFilesPicker((added) => dispatch({ type: "add", files: added }), () => files.length);
  const [renaming, setRenaming] = useState<string | null>(null);
  const active = files.find((f) => f.id === activeId) ?? null;
  const activeIndex = active ? files.indexOf(active) : -1;

  return (
    <div className="flex min-h-0 flex-col">
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
        <h3 className="eyebrow text-muted-foreground text-sm">Files</h3>
        <div className="flex items-center gap-1">
          {/* Phones have no tool strip room for these. */}
          <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!canUndo} onClick={() => dispatch({ type: "undo" })} className="sm:hidden">
            <Undo2 />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!canRedo} onClick={() => dispatch({ type: "redo" })} className="sm:hidden">
            <Redo2 />
          </Button>
          <Button variant="outline" size="sm" disabled={!active} onClick={() => active && downloadGpx(active)}>
            <Download />
            Export
          </Button>
        </div>
      </div>

      <ul className="flex max-h-[32vh] min-h-[4.5rem] flex-col gap-1.5 overflow-y-auto [scrollbar-width:thin]">
        {files.map((file) => {
          const isActive = file.id === activeId;
          return (
            <li key={file.id}>
              <div
                role="button"
                tabIndex={0}
                aria-current={isActive}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  isActive ? "bg-secondary" : "hover:bg-secondary/60",
                )}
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
                  title="Change colour"
                  className="-my-2.5 -ml-3 flex w-5 shrink-0 self-stretch items-center justify-center"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = FILE_COLORS[(FILE_COLORS.indexOf(file.color) + 1) % FILE_COLORS.length];
                    dispatch({ type: "setColor", id: file.id, color: next });
                  }}
                >
                  <span className="block w-1.5 self-stretch rounded-[3px] h-9" style={{ backgroundColor: file.color }} />
                </button>
                <span className="flex min-w-0 flex-1 flex-col">
                  {/* Fixed height: the rename field must not change the row's size. */}
                  <span className="-my-0.5 flex h-7 min-w-0 items-center">
                    {renaming === file.id ? (
                      <RenameInput file={file} dispatch={dispatch} onDone={() => setRenaming(null)} />
                    ) : (
                      <span className="min-w-0 truncate text-[15px] font-semibold" title={file.name}>
                        {file.name}
                      </span>
                    )}
                  </span>
                  <span className="font-display text-muted-foreground text-[13px] tabular-nums">
                    {isActive
                      ? `${formatDistance(totalKm, unit)} · reference route`
                      : `${filePoints(file).length.toLocaleString()} pts`}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={file.visible ? `Hide ${file.name}` : `Show ${file.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({ type: "setVisible", id: file.id, visible: !file.visible });
                  }}
                >
                  {file.visible ? <Eye /> : <EyeOff />}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Actions for the active file sit outside the scrolling list, so they stay
          put whether or not the list is scrolling and never trigger a scrollbar. */}
      {active && (
        <div className="flex items-center justify-end gap-0.5 px-1 pt-1">
          <Button variant="ghost" size="icon-xs" aria-label={`Rename ${active.name}`} onClick={() => setRenaming(active.id)}>
            <Pencil />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Move up" disabled={activeIndex === 0} onClick={() => dispatch({ type: "move", id: active.id, toIndex: activeIndex - 1 })}>
            <ChevronUp />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Move down" disabled={activeIndex === files.length - 1} onClick={() => dispatch({ type: "move", id: active.id, toIndex: activeIndex + 1 })}>
            <ChevronDown />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Duplicate" onClick={() => dispatch({ type: "duplicate", id: active.id, newId: crypto.randomUUID() })}>
            <Copy />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Delete" onClick={() => dispatch({ type: "remove", id: active.id })}>
            <Trash2 />
          </Button>
        </div>
      )}

      {importedList && (
        <div className="mt-3 flex min-h-0 flex-col border-t pt-3">
          <h4 className="eyebrow text-muted-foreground mb-1 text-xs" title="Order sets where each import lands on the reference route">
            Imported routes
          </h4>
          <div className="max-h-[22vh] min-h-[3.5rem] overflow-y-auto [scrollbar-width:thin]">{importedList}</div>
        </div>
      )}

      <div className="mt-2.5 flex shrink-0 flex-col gap-1.5">
        {importControl}
        {picker.input}
        <Button variant="ghost" size="sm" className="text-muted-foreground justify-center" onClick={picker.open}>
          <FolderOpen />
          Open GPX files
        </Button>
        {picker.error && <p className="text-destructive text-xs">{picker.error}</p>}
      </div>
    </div>
  );
}

// The floating Files card (sm and up).
export default function FilesPanel(props: FilesPanelProps) {
  const [dragging, setDragging] = useState(false);
  const picker = useGpxFilesPicker((added) => props.dispatch({ type: "add", files: added }), () => props.files.length);
  return (
    <div
      className={cn(
        "panel animate-in fade-in-0 slide-in-from-left-2 absolute top-24 left-[92px] z-10 flex max-h-[calc(100%-var(--chart-h,0px)-7.5rem)] w-[300px] flex-col p-4 max-sm:hidden",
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
      <FilesPanelBody {...props} />
    </div>
  );
}
