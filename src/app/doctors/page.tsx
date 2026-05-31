import { createClient } from "@/lib/supabase/server";
import { DoctorsTable } from "@/components/doctors/doctors-table";
import type { Doctor } from "@/lib/database.types";

export default async function DoctorsPage() {
  const supabase = await createClient();
  const { data: doctors } = await supabase.from("doctors").select("*").order("full_name");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Doctors</h1>
        <p className="text-sm text-muted-foreground">Manage the anaesthetist pool</p>
      </div>
      <DoctorsTable doctors={(doctors ?? []) as Doctor[]} />
    </div>
  );
}
