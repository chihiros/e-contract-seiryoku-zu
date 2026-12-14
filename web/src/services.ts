export type ServiceId =
  | "cloudsign"
  | "gmosign"
  | "freee"
  | "moneyforward"
  | "docusign"
  | "adobe"
  | "wansign"
  | "paperlogic"
  | "btob"
  | "other"
  | "unknown";

export interface ServiceDef {
  id: ServiceId;
  label: string;
  vendor: string;
  color: string;
}

export const SERVICES: ServiceDef[] = [
  { id: "cloudsign", label: "クラウドサイン", vendor: "弁護士ドットコム", color: "#1F6FEB" },
  { id: "gmosign", label: "GMOサイン", vendor: "GMOグローバルサイン・HD", color: "#E4572E" },
  { id: "freee", label: "freeeサイン", vendor: "freee", color: "#2BB673" },
  { id: "moneyforward", label: "マネーフォワード クラウド契約", vendor: "マネーフォワード", color: "#0B6E4F" },
  { id: "docusign", label: "ドキュサイン", vendor: "DocuSign", color: "#FFC700" },
  { id: "adobe", label: "Adobe Acrobat Sign", vendor: "Adobe", color: "#EB1000" },
  { id: "wansign", label: "WAN-Sign", vendor: "NXワンビシアーカイブズ", color: "#5B2C6F" },
  { id: "paperlogic", label: "paperlogic電子契約", vendor: "paperlogic", color: "#00838F" },
  { id: "btob", label: "BtoBプラットフォーム 契約書", vendor: "インフォマート", color: "#C2185B" },
  { id: "other", label: "その他", vendor: "", color: "#6D4C41" },
  { id: "unknown", label: "未確認/未導入", vendor: "", color: "#d4d4d8" },
];

export const SERVICE_MAP = Object.fromEntries(SERVICES.map((s) => [s.id, s])) as Record<
  ServiceId,
  ServiceDef
>;

export const COLLECTION_DATE = "2026-12-14";
