import Papa from "papaparse";
import type { Adoption, Municipality, RecordRow } from "./types";
import type { ServiceId } from "./services";

const VALID_SERVICES = new Set<ServiceId>([
  "cloudsign",
  "gmosign",
  "freee",
  "moneyforward",
  "docusign",
  "adobe",
  "wansign",
  "paperlogic",
  "btob",
  "other",
  "unnamed",
  "planned",
  "unknown",
]);

export async function loadRecords(): Promise<RecordRow[]> {
  const [muniRes, adoptRes] = await Promise.all([
    fetch(`${import.meta.env.BASE_URL}data/municipalities.json`),
    fetch(`${import.meta.env.BASE_URL}data/adoptions.csv`),
  ]);
  const municipalities = (await muniRes.json()) as Municipality[];
  const csvText = await adoptRes.text();
  const parsed = Papa.parse<Adoption>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const adoptionByCode = new Map<string, Adoption>();
  for (const row of parsed.data) {
    if (!row.code) continue;
    const service = (row.service || "unknown") as ServiceId;
    adoptionByCode.set(row.code, {
      ...row,
      service: VALID_SERVICES.has(service) ? service : "unknown",
      adopted_on: row.adopted_on || "",
      source_url: row.source_url || "",
      notes: row.notes || "",
      stage: row.stage || "",
    });
  }

  return municipalities.map((m) => {
    const a = adoptionByCode.get(m.code);
    if (a) {
      return {
        ...m,
        service: a.service,
        adopted_on: a.adopted_on,
        source_url: a.source_url,
        notes: a.notes,
        stage: a.stage ?? "",
        verified: true,
      };
    }
    return {
      ...m,
      service: "unknown" as ServiceId,
      adopted_on: "",
      source_url: "",
      notes: "",
      stage: "",
      verified: false,
    };
  });
}

export function prefCodeFromMunicipalityCode(code: string): string {
  return code.slice(0, 2);
}
