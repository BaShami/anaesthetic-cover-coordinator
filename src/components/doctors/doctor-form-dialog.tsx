"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { upsertDoctor } from "@/actions/doctors";
import type { Doctor } from "@/lib/database.types";

type Props = {
  doctor?: Doctor;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function DoctorFormDialog({ doctor, open: controlledOpen, onOpenChange }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const result = await upsertDoctor(formData);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(doctor ? "Updated" : "Created");
      setOpen(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!doctor && (
        <DialogTrigger asChild>
          <Button>Add doctor</Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{doctor ? "Edit doctor" : "Add doctor"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {doctor && <input type="hidden" name="id" value={doctor.id} />}
          <div className="space-y-2">
            <Label htmlFor="full_name">Full name</Label>
            <Input id="full_name" name="full_name" required defaultValue={doctor?.full_name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa_number">WhatsApp number</Label>
            <Input
              id="wa_number"
              name="wa_number"
              required
              defaultValue={doctor?.wa_number}
              placeholder="+2782..."
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rate_pct">Rate %</Label>
            <Input
              id="rate_pct"
              name="rate_pct"
              type="number"
              required
              defaultValue={doctor?.rate_pct ?? 100}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="home_hospitals">Home hospitals (comma-separated)</Label>
            <Input
              id="home_hospitals"
              name="home_hospitals"
              defaultValue={doctor?.home_hospitals.join(", ")}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              name="active"
              id="active"
              defaultChecked={doctor?.active ?? true}
            />
            <Label htmlFor="active">Active</Label>
          </div>
          <Button type="submit" className="w-full">
            Save
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
