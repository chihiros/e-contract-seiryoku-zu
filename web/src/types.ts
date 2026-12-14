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
  /** service が planned の行の段階（公募・入札中、導入予定、実証中、検討中） */
  stage?: string;
}

export interface RecordRow extends Municipality {
  service: ServiceId;
  adopted_on: string;
  source_url: string;
  notes: string;
  stage: string;
  verified: boolean;
}
