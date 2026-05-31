"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { DoctorFormDialog } from "@/components/doctors/doctor-form-dialog";
import { deleteDoctor } from "@/actions/doctors";
import type { Doctor } from "@/lib/database.types";

export function DoctorsTable({ doctors }: { doctors: Doctor[] }) {
  const [editing, setEditing] = useState<Doctor | null>(null);

  async function handleDelete(id: string) {
    if (!confirm("Delete this doctor?")) return;
    const result = await deleteDoctor(id);
    if (!result.ok) toast.error(result.error);
    else toast.success("Deleted");
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <DoctorFormDialog />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>WhatsApp</TableHead>
            <TableHead>Rate</TableHead>
            <TableHead>Hospitals</TableHead>
            <TableHead>Status</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {doctors.map((doc) => (
            <TableRow key={doc.id}>
              <TableCell>{doc.full_name}</TableCell>
              <TableCell className="font-mono text-xs">{doc.wa_number}</TableCell>
              <TableCell>{doc.rate_pct}%</TableCell>
              <TableCell className="max-w-xs text-xs">{doc.home_hospitals.join(", ")}</TableCell>
              <TableCell>
                <Badge variant={doc.active ? "success" : "secondary"}>
                  {doc.active ? "Active" : "Inactive"}
                </Badge>
              </TableCell>
              <TableCell className="space-x-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(doc)}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(doc.id)}>
                  Delete
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {editing && (
        <DoctorFormDialog doctor={editing} open onOpenChange={() => setEditing(null)} />
      )}
    </div>
  );
}
