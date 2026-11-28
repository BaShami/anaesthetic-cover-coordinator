"use client";

import { DateTime } from "luxon";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { ZONE } from "@/lib/timezone";
import type { AvailabilityBlock, Doctor } from "@/lib/database.types";
import { AdminBlockDialog } from "@/components/board/admin-block-dialog";

type Props = {
  doctors: Doctor[];
  blocks: AvailabilityBlock[];
  weekStartIso: string;
};

export function PoolWeekGrid({ doctors, blocks, weekStartIso }: Props) {
  const weekStart = DateTime.fromISO(weekStartIso, { zone: ZONE }).startOf("day");
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i })),
    [weekStart],
  );

  const blocksByDoctorDay = useMemo(() => {
    const map = new Map<string, AvailabilityBlock[]>();
    for (const b of blocks) {
      const dayKey = DateTime.fromISO(b.starts_at, { zone: "utc" })
        .setZone(ZONE)
        .toISODate()!;
      const key = `${b.doctor_id}:${dayKey}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(b);
    }
    return map;
  }, [blocks]);

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b bg-muted/40">
            <th className="sticky left-0 z-10 bg-muted/40 p-2 text-left font-medium min-w-[180px]">
              Doctor
            </th>
            {days.map((d) => (
              <th key={d.toISODate()} className="p-2 text-center font-medium min-w-[90px]">
                <div>{d.toFormat("ccc", { locale: "en-GB" })}</div>
                <div className="text-xs text-muted-foreground">{d.toFormat("d MMM")}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {doctors.map((doc) => (
            <tr key={doc.id} className="border-b hover:bg-muted/20">
              <td className="sticky left-0 z-10 bg-background p-2 align-top">
                <div className="font-medium">{doc.full_name}</div>
                <div className="text-xs text-muted-foreground">{doc.rate_pct}%</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {doc.home_hospitals.slice(0, 2).map((h) => (
                    <Badge key={h} variant="outline" className="text-[10px] px-1 py-0">
                      {h.split(" ").slice(-1)[0]}
                    </Badge>
                  ))}
                </div>
                <AdminBlockDialog doctor={doc} />
              </td>
              {days.map((d) => {
                const key = `${doc.id}:${d.toISODate()}`;
                const dayBlocks = blocksByDoctorDay.get(key) ?? [];
                const busy = dayBlocks.some((b) => b.confirmed);
                return (
                  <td
                    key={key}
                    className={`p-1 align-top h-16 border-l ${
                      busy ? "bg-slate-200/80 dark:bg-slate-700/50" : ""
                    }`}
                  >
                    <div className="space-y-0.5">
                      {dayBlocks.map((b) => (
                        <div
                          key={b.id}
                          title={`${DateTime.fromISO(b.starts_at).setZone(ZONE).toFormat("HH:mm")}–${DateTime.fromISO(b.ends_at).setZone(ZONE).toFormat("HH:mm")}`}
                          className={`rounded px-1 text-[10px] leading-tight ${
                            b.confirmed
                              ? "bg-slate-600 text-white"
                              : "border border-dashed border-slate-500 text-slate-600"
                          }`}
                        >
                          {DateTime.fromISO(b.starts_at).setZone(ZONE).toFormat("HH:mm")}
                        </div>
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
