"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";

const HOSPITALS = [
  "All hospitals",
  "Netcare Pretoria East",
  "Life Groenkloof",
  "Mediclinic Kloof",
];

export function BoardFilters({ weekStart }: { weekStart: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const hospital = params.get("hospital") ?? "All hospitals";

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.push(`/board?${next.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="space-y-1">
        <Label className="text-xs">Week starting</Label>
        <Input
          type="date"
          className="w-40"
          defaultValue={weekStart.includes("T") ? weekStart.slice(0, 10) : weekStart}
          onChange={(e) => update("week", e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Hospital</Label>
        <Select value={hospital} onValueChange={(v) => update("hospital", v === "All hospitals" ? "" : v)}>
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {HOSPITALS.map((h) => (
              <SelectItem key={h} value={h}>
                {h}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
