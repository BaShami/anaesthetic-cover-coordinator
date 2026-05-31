"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { assignDoctorToRequest, findCoverCandidates } from "@/actions/assignments";
import type { CoverCandidate } from "@/lib/matching/find-candidates";
import type { CoverRequest, Doctor } from "@/lib/database.types";

export function RequestDetailClient({
  request,
  allDoctors,
}: {
  request: CoverRequest;
  allDoctors: Doctor[];
}) {
  const [candidates, setCandidates] = useState<CoverCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [overrideDoctorId, setOverrideDoctorId] = useState<string | null>(null);
  const [directDoctorId, setDirectDoctorId] = useState<string>("");

  async function handleFindCover() {
    setLoading(true);
    try {
      const list = await findCoverCandidates(request.id);
      setCandidates(list);
      if (list.length === 0) toast.message("No free candidates found");
    } catch {
      toast.error("Failed to find candidates");
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(doctorId: string, override = false) {
    const result = await assignDoctorToRequest(request.id, doctorId, override);
    if ("needsOverride" in result && result.needsOverride) {
      setOverrideDoctorId(doctorId);
      return;
    }
    if (!result.ok) {
      toast.error("error" in result ? result.error : "Failed");
      return;
    }
    toast.success("Assigned and doctor notified");
    setOverrideDoctorId(null);
    window.location.reload();
  }

  const isOpen = request.status === "open";

  return (
    <div className="space-y-8">
      {isOpen && (
        <>
          <section className="space-y-3">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-medium">Find cover</h2>
              <Button onClick={handleFindCover} disabled={loading}>
                {loading ? "Searching…" : "Find cover"}
              </Button>
            </div>
            {candidates && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Rate</TableHead>
                    <TableHead>Hospital</TableHead>
                    <TableHead>Free</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {candidates.map(({ doctor, familiar }) => (
                    <TableRow key={doctor.id}>
                      <TableCell>{doctor.full_name}</TableCell>
                      <TableCell>{doctor.rate_pct}%</TableCell>
                      <TableCell>
                        {familiar ? (
                          <Badge variant="success">Familiar</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>✓</TableCell>
                      <TableCell>
                        <Button size="sm" onClick={() => handleApprove(doctor.id)}>
                          Approve
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>

          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="text-lg font-medium">Direct assign</h2>
            <p className="text-sm text-muted-foreground">
              Assign any doctor in the pool (not limited to matched candidates).
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Select value={directDoctorId} onValueChange={setDirectDoctorId}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Select doctor" />
                </SelectTrigger>
                <SelectContent>
                  {allDoctors.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.full_name} ({d.rate_pct}%)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                disabled={!directDoctorId}
                onClick={() => handleApprove(directDoctorId)}
              >
                Assign & notify
              </Button>
            </div>
          </section>
        </>
      )}

      <AlertDialog open={!!overrideDoctorId} onOpenChange={() => setOverrideDoctorId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Scheduling conflict</AlertDialogTitle>
            <AlertDialogDescription>
              This doctor has an overlapping block or assignment. Proceed with override?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => overrideDoctorId && handleApprove(overrideDoctorId, true)}
            >
              Override & assign
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
