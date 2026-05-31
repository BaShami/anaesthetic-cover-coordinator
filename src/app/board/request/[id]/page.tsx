import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { RequestDetailClient } from "@/components/board/request-detail-client";
import { formatSast, requestEndIso } from "@/lib/timezone";
import type { CoverRequest, Doctor } from "@/lib/database.types";

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: request }, { data: doctors }] = await Promise.all([
    supabase.from("requests").select("*").eq("id", id).single(),
    supabase.from("doctors").select("*").eq("active", true).order("full_name"),
  ]);

  if (!request) notFound();
  const req = request as CoverRequest;
  const end = requestEndIso(req.starts_at, req.duration_min);

  return (
    <div className="space-y-6">
      <Link href="/board" className="text-sm text-primary hover:underline">
        ← Back to board
      </Link>
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">
            {req.specialty} — {req.hospital}
          </h1>
          <Badge variant={req.status === "assigned" ? "success" : "warning"}>
            {req.status}
          </Badge>
        </div>
        <p className="text-muted-foreground mt-1">
          Surgeon: {req.surgeon} · {formatSast(req.starts_at)} – {formatSast(end, "HH:mm")} ·{" "}
          {req.duration_min} min
        </p>
      </div>
      <RequestDetailClient request={req} allDoctors={(doctors ?? []) as Doctor[]} />
    </div>
  );
}
