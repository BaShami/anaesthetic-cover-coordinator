import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSast } from "@/lib/timezone";
import type { CoverRequest } from "@/lib/database.types";

export function TheatreCards({ requests }: { requests: CoverRequest[] }) {
  if (requests.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No theatre lists for this filter.</p>
    );
  }

  return (
    <div className="space-y-3">
      {requests.map((req) => {
        const covered = req.status === "assigned";
        return (
          <Link key={req.id} href={`/board/request/${req.id}`}>
            <Card
              className={`cursor-pointer transition-shadow hover:shadow-md border-l-4 ${
                covered ? "border-l-emerald-500" : "border-l-amber-500"
              }`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{req.specialty}</CardTitle>
                  <Badge variant={covered ? "success" : "warning"}>
                    {covered ? "Covered" : "Needs cover"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-1">
                <p>{req.hospital}</p>
                <p>Surgeon: {req.surgeon}</p>
                <p>{formatSast(req.starts_at)} · {req.duration_min} min</p>
              </CardContent>
            </Card>
          </Link>
        );
      })}
    </div>
  );
}
