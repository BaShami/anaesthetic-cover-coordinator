"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function upsertDoctor(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated" };

  const id = formData.get("id") as string | null;
  const full_name = formData.get("full_name") as string;
  const wa_number = formData.get("wa_number") as string;
  const rate_pct = parseInt(formData.get("rate_pct") as string, 10);
  const home_hospitals = (formData.get("home_hospitals") as string)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const active = formData.get("active") === "on" || formData.get("active") === "true";

  const row = { full_name, wa_number, rate_pct, home_hospitals, active };

  if (id) {
    const { error } = await supabase.from("doctors").update(row).eq("id", id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("doctors").insert(row);
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/doctors");
  revalidatePath("/board");
  return { ok: true };
}

export async function deleteDoctor(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated" };

  const { error } = await supabase.from("doctors").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/doctors");
  revalidatePath("/board");
  return { ok: true };
}
