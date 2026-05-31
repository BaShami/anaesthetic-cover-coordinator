"use client";

import { useState } from "react";
import { DateTime } from "luxon";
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
import { upsertAdminBlock } from "@/actions/availability";
import { ZONE } from "@/lib/timezone";
import type { Doctor } from "@/lib/database.types";

export function AdminBlockDialog({ doctor }: { doctor: Doctor }) {
  const [open, setOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);

  const defaultDay = DateTime.now().setZone(ZONE).plus({ days: 1 });
  const [start, setStart] = useState(defaultDay.set({ hour: 9, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm"));
  const [end, setEnd] = useState(defaultDay.set({ hour: 12, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mm"));

  async function submit(override = false) {
    const result = await upsertAdminBlock(doctor.id, start, end, override);
    if ("needsOverride" in result && result.needsOverride) {
      setOverrideOpen(true);
      return;
    }
    if (!result.ok) {
      toast.error("error" in result ? result.error : "Failed");
      return;
    }
    toast.success("Block saved and doctor notified");
    setOpen(false);
    setOverrideOpen(false);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="link" size="sm" className="h-auto p-0 text-xs">
            Add block
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Block time — {doctor.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Start (SAST)</Label>
              <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>End (SAST)</Label>
              <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
            <Button onClick={() => submit(false)} className="w-full">
              Save & notify doctor
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={overrideOpen} onOpenChange={setOverrideOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Conflict detected</AlertDialogTitle>
            <AlertDialogDescription>
              This doctor already has a block or confirmed assignment overlapping this time. Override
              anyway?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => submit(true)}>Override</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
