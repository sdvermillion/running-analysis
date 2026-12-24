"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Copy, Download, Eye, EyeOff, FolderOpen, Merge, Pencil, Redo2, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ReducePointsControl from "@/components/ReducePointsControl";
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
export function FilesPanelBody({ files, activeId, canUndo, canRedo, dispatch, totalKm, unit, importControl }: FilesPanelProps) {
  const picker = useGpxFilesPicker((added) => dispatch({ type: "add", files: added }), () => files.length);
  const [renaming, setRenaming] = useState<string | null>(null);
  const active = files.find((f) => f.id === activeId) ?? null;
  const activeIndex = active ? files.indexOf(active) : -1;
  // Merge mode: ids in the order they were picked, which is the join order.
  // null when not merging. Ids of deleted files are ignored.
  const [picked, setPicked] = useState<string[] | null>(null);
  const mergeIds = (picked ?? []).filter((id) => files.some((f) => f.id === id));
  const merging = picked !== null && files.length >= 2;
  const togglePicked = (id: string) =>
    setPicked((p) => (p ?? []).includes(id) ? (p ?? []).filter((x) => x !== id) : [...(p ?? []), id]);
  const doMerge = () => {
    dispatch({ type: "merge", ids: mergeIds, newId: crypto.randomUUID() });
    setPicked(null);
  };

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
          const order = mergeIds.indexOf(file.id) + 1;
          const pick = () => (merging ? togglePicked(file.id) : dispatch({ type: "setActive", id: file.id }));
          return (
            <li key={file.id}>
              <div
                role="button"
                tabIndex={0}
                aria-current={merging ? undefined : isActive}
                aria-pressed={merging ? order > 0 : undefined}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  (merging ? order > 0 : isActive) ? "bg-secondary" : "hover:bg-secondary/60",
                )}
                onClick={pick}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    pick();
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
                {merging && (
                  <span
                    aria-hidden
                    className={cn(
                      "font-display flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums",
                      order > 0 ? "border-primary bg-primary text-primary-foreground" : "border-input",
                    )}
                  >
                    {order > 0 ? order : ""}
                  </span>
                )}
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
                    {isActive && !merging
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
      {merging && (
        <div className="mt-2 flex shrink-0 flex-col gap-1.5">
          <p className="text-muted-foreground text-xs">
            Pick files in the order to join them. The originals are kept.
          </p>
          <div className="flex gap-1.5">
            <Button size="sm" className="flex-1" disabled={mergeIds.length < 2} onClick={doMerge}>
              <Merge />
              {mergeIds.length < 2 ? "Merge" : `Merge ${mergeIds.length} files`}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {active && !merging && (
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
          <Button variant="ghost" size="icon-xs" aria-label="Merge files" title="Merge files" disabled={files.length < 2} onClick={() => setPicked([active.id])}>
            <Merge />
          </Button>
          <ReducePointsControl file={active} unit={unit} dispatch={dispatch} />
          <Button variant="ghost" size="icon-xs" aria-label="Delete" onClick={() => dispatch({ type: "remove", id: active.id })}>
            <Trash2 />
          </Button>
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
