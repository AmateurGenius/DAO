import { useId } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@waveso/ui/select";

import { isPerspective, type Perspective } from "./ranking";

/** The "Perspective" select above a vote list. */
export function PerspectiveSelect({
  perspective,
  perspectives,
  onChange,
}: {
  perspective: Perspective;
  perspectives: { value: Perspective; label: string }[];
  onChange: (next: Perspective) => void;
}) {
  const label = useId();
  return (
    <div className="flex shrink-0 items-center gap-2 text-sm text-muted">
      <span id={label}>Perspective</span>
      <Select
        items={perspectives}
        value={perspective}
        onValueChange={(next) => {
          if (isPerspective(next)) onChange(next);
        }}
      >
        <SelectTrigger size="sm" aria-labelledby={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {perspectives.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
