import { Suspense } from "react";
import { DateTime } from "luxon";
import { createClient } from "@/lib/supabase/server";
import { BoardFilters } from "@/components/board/board-filters";
import { PoolWeekGrid } from "@/components/board/pool-week-grid";
import { TheatreCards } from "@/components/board/theatre-cards";
import { ZONE, weekStartSast } from "@/lib/timezone";
import type { AvailabilityBlock, CoverRequest, Doctor } from "@/lib/database.types";

type SearchParams = Promise<{ week?: string; hospital?: string }>;

export default async function BoardPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const supabase = await createClient();

  const weekStart = params.week
    ? DateTime.fromISO(params.week, { zone: ZONE }).startOf("day")
    : weekStartSast();

  const weekEnd = weekStart.plus({ days: 7 });
  const weekStartUtc = weekStart.toUTC().toISO()!;
  const weekEndUtc = weekEnd.toUTC().toISO()!;

  const [{ data: doctors }, { data: blocks }, { data: requests }] = await Promise.all([
    supabase.from("doctors").select("*").eq("active", true).order("full_name"),
    supabase
      .from("availability_blocks")
      .select("*")
      .lt("starts_at", weekEndUtc)
      .gt("ends_at", weekStartUtc),
    supabase
      .from("requests")
      .select("*")
      .gte("starts_at", weekStartUtc)
      .lt("starts_at", weekEndUtc)
      .order("starts_at"),
  ]);

  const hospitalFilter = params.hospital;
  const filteredRequests = (requests ?? []).filter((r) => {
    const req = r as CoverRequest;
    if (!hospitalFilter) return true;
    return req.hospital === hospitalFilter;
  }) as CoverRequest[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Cover board</h1>
        <p className="text-muted-foreground text-sm">
          Week of {weekStart.toFormat("d MMM yyyy")} (SAST)
        </p>
      </div>

      <Suspense fallback={<div className="h-10" />}>
        <BoardFilters weekStart={weekStart.toISO()!} />
      </Suspense>

      <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
        <section>
          <h2 className="mb-3 text-lg font-medium">Theatre lists</h2>
          <TheatreCards requests={filteredRequests} />
        </section>
        <section>
          <h2 className="mb-3 text-lg font-medium">Doctor pool</h2>
          <PoolWeekGrid
            doctors={(doctors ?? []) as Doctor[]}
            blocks={(blocks ?? []) as AvailabilityBlock[]}
            weekStartIso={weekStart.toISO()!}
          />
        </section>
      </div>
    </div>
  );
}
