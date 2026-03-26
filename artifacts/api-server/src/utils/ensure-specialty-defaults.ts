import { db } from "@workspace/db";
import { contractorSpecialtiesTable } from "@workspace/db/schema";

const DEFAULT_SPECIALTIES = [
  "Crew Lead",
  "Electrician",
  "Plumber",
  "HVAC",
  "Painting",
  "Flooring",
  "Tile Installer",
  "Countertop Installer",
  "Cabinet Installer",
];

export async function ensureDefaultSpecialties(): Promise<void> {
  const existing = await db
    .select({ id: contractorSpecialtiesTable.id })
    .from(contractorSpecialtiesTable)
    .limit(1);
  if (existing.length === 0) {
    await db.insert(contractorSpecialtiesTable).values(
      DEFAULT_SPECIALTIES.map((name) => ({ name, active: true }))
    );
  }
}
