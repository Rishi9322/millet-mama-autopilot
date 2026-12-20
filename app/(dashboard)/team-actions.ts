"use server";
// Founder-only actions: remove a teammate, load or remove the demo data.
import { revalidatePath } from "next/cache";
import { requireFounder } from "@/app/guard";
import { getDb } from "@/lib/db";
import { removeUser } from "@/lib/users";
import { clearDemo, seedDemo } from "@/lib/demo";

export async function removeUserAction(form: FormData) {
  await requireFounder();
  await removeUser(await getDb(), String(form.get("email") ?? ""));
  revalidatePath("/team");
}

export async function loadDemoAction() {
  await requireFounder();
  await seedDemo(await getDb());
  revalidatePath("/", "layout");
}

export async function clearDemoAction() {
  await requireFounder();
  await clearDemo(await getDb());
  revalidatePath("/", "layout");
}
