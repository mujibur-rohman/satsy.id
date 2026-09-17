"use client";

import React from "react";

import { cn } from "@/lib/utils";
import { CheckboxCheckIcon, CheckboxIndeterminateIcon } from "../icons";
import { checkboxBoxVariants, CheckboxColor, CheckboxSize } from "./checkbox";

// ─── Data model ─────────────────────────────────────────────────────────────────

export interface CheckboxTreeItem {
  id: string;
  label: React.ReactNode;
  children?: CheckboxTreeItem[];
}

type NodeState = "checked" | "unchecked" | "indeterminate";

function getLeafIds(node: CheckboxTreeItem): string[] {
  if (!node.children || node.children.length === 0) return [node.id];
  return node.children.flatMap(getLeafIds);
}

function getNodeState(
  node: CheckboxTreeItem,
  checkedIds: ReadonlySet<string>,
): NodeState {
  if (!node.children || node.children.length === 0) {
    return checkedIds.has(node.id) ? "checked" : "unchecked";
  }
  const childStates = node.children.map((child) =>
    getNodeState(child, checkedIds),
  );
  if (childStates.every((state) => state === "checked")) return "checked";
  if (childStates.every((state) => state === "unchecked")) return "unchecked";
  return "indeterminate";
}

// ─── Chevron — traced from the Figma "nav-arrow-right"/"nav-arrow-down" vectors,
//     collapsed = pointing right, expanded = rotated 90deg to point down ────────

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M6 4L10 8L6 12"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─── Row (recursive) ────────────────────────────────────────────────────────────
// Indentation is computed, not hardcoded per depth, since a tree's depth is
// unbounded: each level adds 24px (matches the Figma `pl-[var(--24,24px)]`
// tokens on Level=01), and a row with no expand chevron gets an extra ~22px
// (chevron width + gap) so its label lines up under a sibling that has one —
// this is what produces the Figma `pl-[var(--padding-72,72px)]` leaf rows
// two levels deep (24*2 + 22 ≈ 72, rounded to Figma's clean value).

interface TreeNodeProps {
  node: CheckboxTreeItem;
  depth: number;
  color: CheckboxColor;
  checkedIds: ReadonlySet<string>;
  expandedIds: ReadonlySet<string>;
  onToggleChecked: (node: CheckboxTreeItem) => void;
  onToggleExpanded: (id: string) => void;
}

function TreeNode({
  node,
  depth,
  color,
  checkedIds,
  expandedIds,
  onToggleChecked,
  onToggleExpanded,
}: TreeNodeProps) {
  const hasChildren = !!node.children && node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const state = getNodeState(node, checkedIds);
  const isChecked = state === "checked";
  const isIndeterminate = state === "indeterminate";

  return (
    <div className="flex w-full flex-col items-start gap-1.5">
      <div
        className="flex items-center gap-1.5"
        style={{ paddingLeft: depth * 24 + (hasChildren ? 0 : 22) }}
      >
        {hasChildren && (
          <button
            type="button"
            onClick={() => onToggleExpanded(node.id)}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? "Collapse" : "Expand"}
            className="flex size-4 shrink-0 items-center justify-center text-icon-500"
          >
            <ChevronIcon
              className={cn(
                "size-4 transition-transform duration-150",
                isExpanded && "rotate-90",
              )}
            />
          </button>
        )}

        <label className="group inline-flex cursor-pointer items-start gap-2 font-arimo">
          <input
            type="checkbox"
            className="peer sr-only"
            checked={isChecked}
            onChange={() => onToggleChecked(node)}
            ref={(el) => {
              if (el) el.indeterminate = isIndeterminate;
            }}
          />
          <span
            className={checkboxBoxVariants({
              size: CheckboxSize.SM,
              visual: isChecked || isIndeterminate ? "filled" : "unchecked",
              color,
              error: false,
              disabled: false,
            })}
          >
            {isIndeterminate ? (
              <CheckboxIndeterminateIcon />
            ) : isChecked ? (
              <CheckboxCheckIcon />
            ) : null}
          </span>
          <span className="pt-px text-paragraph-s font-medium text-text-primary">
            {node.label}
          </span>
        </label>
      </div>

      {hasChildren && isExpanded && (
        <div className="flex w-full flex-col items-start gap-1.5">
          {node.children!.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              color={color}
              checkedIds={checkedIds}
              expandedIds={expandedIds}
              onToggleChecked={onToggleChecked}
              onToggleExpanded={onToggleExpanded}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CheckboxTreeProps extends React.HTMLAttributes<HTMLDivElement> {
  items: CheckboxTreeItem[];
  /** Fill color for checked/indeterminate boxes — same as `Checkbox`'s `color` */
  color?: CheckboxColor;
  /** Leaf-node ids that are checked (controlled) — a parent's state is always derived from its descendants, never stored directly */
  checkedIds?: string[];
  defaultCheckedIds?: string[];
  onCheckedIdsChange?: (checkedIds: string[]) => void;
  expandedIds?: string[];
  defaultExpandedIds?: string[];
  onExpandedIdsChange?: (expandedIds: string[]) => void;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function CheckboxTree({
  items,
  color = CheckboxColor.Primary,
  checkedIds,
  defaultCheckedIds = [],
  onCheckedIdsChange,
  expandedIds,
  defaultExpandedIds = [],
  onExpandedIdsChange,
  className,
  ...props
}: CheckboxTreeProps) {
  const [uncontrolledCheckedIds, setUncontrolledCheckedIds] =
    React.useState(defaultCheckedIds);
  const isCheckedControlled = checkedIds !== undefined;
  const checkedList = isCheckedControlled ? checkedIds : uncontrolledCheckedIds;
  const checkedSet = React.useMemo(() => new Set(checkedList), [checkedList]);

  const [uncontrolledExpandedIds, setUncontrolledExpandedIds] =
    React.useState(defaultExpandedIds);
  const isExpandedControlled = expandedIds !== undefined;
  const expandedList = isExpandedControlled
    ? expandedIds
    : uncontrolledExpandedIds;
  const expandedSet = React.useMemo(
    () => new Set(expandedList),
    [expandedList],
  );

  const handleToggleChecked = (node: CheckboxTreeItem) => {
    const state = getNodeState(node, checkedSet);
    const leafIds = getLeafIds(node);
    const next = new Set(checkedSet);
    if (state === "checked") {
      leafIds.forEach((id) => next.delete(id));
    } else {
      leafIds.forEach((id) => next.add(id));
    }
    const nextList = Array.from(next);
    if (!isCheckedControlled) setUncontrolledCheckedIds(nextList);
    onCheckedIdsChange?.(nextList);
  };

  const handleToggleExpanded = (id: string) => {
    const next = new Set(expandedSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const nextList = Array.from(next);
    if (!isExpandedControlled) setUncontrolledExpandedIds(nextList);
    onExpandedIdsChange?.(nextList);
  };

  return (
    <div {...props} className={cn("flex w-full flex-col items-start gap-1.5", className)}>
      {items.map((node) => (
        <TreeNode
          key={node.id}
          node={node}
          depth={0}
          color={color}
          checkedIds={checkedSet}
          expandedIds={expandedSet}
          onToggleChecked={handleToggleChecked}
          onToggleExpanded={handleToggleExpanded}
        />
      ))}
    </div>
  );
}

CheckboxTree.displayName = "CheckboxTree";

export default CheckboxTree;
