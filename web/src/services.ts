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
  | "unnamed"
  | "planned"
  | "unknown";

export interface ServiceDef {
  id: ServiceId;
  label: string;
  vendor: string;
  color: string;
  /** 導入前の状態。地図と見本を斜線にして、シェアに含めない */
  hatched?: boolean;
}

/** 斜線の下地の色 */
export const HATCH_BASE = "#fdf3e1";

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
  { id: "unnamed", label: "導入済み（サービス名不明）", vendor: "", color: "#8394ad" },
  { id: "planned", label: "導入検討・調達中", vendor: "", color: "#b45309", hatched: true },
  { id: "unknown", label: "未確認/未導入", vendor: "", color: "#d4d4d8" },
];

/** 一覧や表の見本に使う背景 */
export function swatchBackground(s: ServiceDef): string {
  return s.hatched
    ? `repeating-linear-gradient(45deg, ${s.color} 0 1.5px, ${HATCH_BASE} 1.5px 3px)`
    : s.color;
}

/** 地図の塗り。斜線は map.ts が用意する pattern を参照する */
export function mapFill(s: ServiceDef): string {
  return s.hatched ? `url(#hatch-${s.id})` : s.color;
}

export const SERVICE_MAP = Object.fromEntries(SERVICES.map((s) => [s.id, s])) as Record<
  ServiceId,
  ServiceDef
>;

export const COLLECTION_DATE = "2026-12-14";
