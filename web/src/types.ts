import type { ServiceId } from "./services";

export interface Municipality {
  code: string;
  prefecture: string;
  name: string;
  type: "prefecture" | "municipality";
  gun?: string;
}

export interface Adoption {
  code: string;
  prefecture: string;
  name: string;
  service: ServiceId;
  adopted_on: string;
  source_url: string;
  notes: string;
}

export interface RecordRow extends Municipality {
  service: ServiceId;
  adopted_on: string;
  source_url: string;
  notes: string;
  verified: boolean;
}
