import * as d3 from "d3";
import { feature, mesh } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import type { RecordRow } from "./types";
import { HATCH_BASE, mapFill, SERVICE_MAP, SERVICES, type ServiceId } from "./services";

type Props = {
  N03_001?: string;
  N03_003?: string;
  N03_004?: string;
  N03_007?: string;
};

/** 全国図の表示単位。municipality は全市区町村を一度に描く（お試し） */
export type NationUnit = "prefecture" | "municipality";

export type MapSelection =
  | { level: "nation"; unit: NationUnit }
  | { level: "prefecture"; prefName: string; prefCode: string };

type Area = Feature<Polygon | MultiPolygon, Props>;
type Regions = d3.Selection<SVGPathElement, Area, SVGGElement, unknown>;

/** 地図上の描画枠。includes に合う島だけを extent に収めて描く */
type Frame = {
  includes: (lon: number, lat: number) => boolean;
  extent: [[number, number], [number, number]];
  label?: string;
};

type Topo = Topology<Record<string, GeometryCollection<Props>>>;

const PREFECTURES_URL = `${import.meta.env.BASE_URL}geo/prefectures-only.topojson`;
const municipalitiesUrl = (prefCode: string) =>
  `${import.meta.env.BASE_URL}geo/municipalities/${prefCode}.topojson`;

const topologies = new Map<string, Promise<Topo>>();

/** 全市区町村の表示は47ファイルを使うので、読み込んだ地図は使い回す */
function loadTopology(url: string): Promise<Topo> {
  let topology = topologies.get(url);
  if (!topology) {
    topology = fetch(url).then((res) => res.json() as Promise<Topo>);
    topology.catch(() => topologies.delete(url));
    topologies.set(url, topology);
  }
  return topology;
}

const WIDTH = 840;
const HEIGHT = 800;
// 輪郭線を持たないので、白い背景に埋もれない濃さにする
const FILTERED_OUT = "#e4e4e7";
// 「未確認/未導入」を選んだとき。ふだんの薄いグレーでは対象外と見分けられない
const UNKNOWN_SELECTED = "#8f8f96";

const FULL_FRAMES: Frame[] = [
  { includes: () => true, extent: [[12, 12], [WIDTH - 12, HEIGHT - 12]] },
];

// 本土を大きく見せ、沖縄・奄美は左上の別枠に置く。小笠原などの遠い離島はどの枠にも入れない
const NATION_FRAMES: Frame[] = [
  { includes: (_lon, lat) => lat >= 30, extent: [[12, 12], [WIDTH - 12, HEIGHT - 12]] },
  { includes: (lon, lat) => lat < 30 && lon < 132, extent: [[20, 44], [376, 310]], label: "沖縄・奄美" },
];

// 23区・多摩を大きく見せ、伊豆諸島は別枠に置く。小笠原諸島は描かない
const TOKYO_FRAMES: Frame[] = [
  { includes: (_lon, lat) => lat >= 35.2, extent: [[12, 12], [WIDTH - 12, 500]] },
  { includes: (_lon, lat) => lat >= 32 && lat < 35.2, extent: [[308, 560], [532, 780]], label: "伊豆諸島" },
];

/** 点の並びの中心が枠の対象範囲にあるか */
function isInFrame(points: Position[], frame: Frame): boolean {
  return frame.includes(d3.mean(points, (p) => p[0])!, d3.mean(points, (p) => p[1])!);
}

function clipToFrame(features: Area[], frame: Frame): Area[] {
  return features.flatMap((f): Area[] => {
    if (!f.geometry) return [];
    const polygons =
      f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const coordinates = polygons.filter(([ring]) => isInFrame(ring, frame));
    return coordinates.length
      ? [{ ...f, geometry: { type: "MultiPolygon", coordinates } }]
      : [];
  });
}

/** 地図の下に出す、色と省略範囲の説明 */
export function mapNote(sel: MapSelection, service: ServiceId | "all"): string {
  const hatch = service === "all" ? "斜線は導入を検討・調達中です。" : "";
  if (sel.level === "prefecture") {
    const base = `色は各市区町村が導入しているサービスです。${hatch}`;
    return sel.prefCode === "13"
      ? `${base}小笠原諸島は地図に表示していません（一覧で確認できます）。`
      : base;
  }
  if (sel.unit === "municipality") {
    return `色は各市区町村が導入しているサービスです（都道府県庁は含みません）。${hatch}濃い線は県境です。小笠原諸島などの遠い離島は省略しています。`;
  }
  if (service === "unknown") {
    return "濃いグレーは、都道府県庁の導入が確認できていない都道府県です。小笠原諸島などの遠い離島は省略しています。";
  }
  let base = `色は都道府県庁が導入しているサービスです。${hatch}`;
  if (service === "planned") {
    base = "都道府県庁か域内の市区町村が、導入を検討・調達中の都道府県に斜線が付きます。";
  } else if (service === "unnamed") {
    base = "都道府県庁か域内の市区町村に、サービス名を確認できない導入がある都道府県に色が付きます。";
  } else if (service !== "all") {
    base = "都道府県庁か域内の市区町村が、選択中のサービスを導入している都道府県に色が付きます。";
  }
  return `${base}小笠原諸島などの遠い離島は省略しています。`;
}

export interface MapController {
  setSelection: (sel: MapSelection) => Promise<void>;
  setFilter: (service: ServiceId | "all") => void;
  highlight: (code: string | null) => void;
  destroy: () => void;
}

function colorFor(
  code: string | undefined,
  byCode: Map<string, RecordRow>,
  serviceFilter: ServiceId | "all",
): string {
  if (!code) return SERVICE_MAP.unknown.color;
  const row = byCode.get(code);
  const service = row?.service ?? "unknown";
  if (serviceFilter !== "all" && service !== serviceFilter) {
    return FILTERED_OUT;
  }
  if (serviceFilter === "unknown") return UNKNOWN_SELECTED;
  return mapFill(SERVICE_MAP[service]);
}

function majorityService(
  prefName: string,
  records: RecordRow[],
  serviceFilter: ServiceId | "all",
): ServiceId {
  const rows = records.filter(
    (r) => r.prefecture === prefName && r.type === "municipality",
  );
  const counts = new Map<ServiceId, number>();
  for (const r of rows) {
    if (serviceFilter !== "all" && r.service !== serviceFilter) continue;
    if (r.service === "unknown") continue;
    counts.set(r.service, (counts.get(r.service) || 0) + 1);
  }
  // Prefer prefectural government's own adoption for overview tint
  const prefGov = records.find((r) => r.type === "prefecture" && r.name === prefName);
  if (prefGov && prefGov.service !== "unknown") {
    if (serviceFilter === "all" || prefGov.service === serviceFilter) {
      return prefGov.service;
    }
  }
  let best: ServiceId = "unknown";
  let bestN = 0;
  for (const [s, n] of counts) {
    if (n > bestN) {
      best = s;
      bestN = n;
    }
  }
  return best;
}

export function createMap(
  container: HTMLElement,
  records: RecordRow[],
  onSelect: (sel: MapSelection) => void,
  onHover: (row: RecordRow | null, event?: MouseEvent) => void,
): MapController {
  const byCode = new Map(records.map((r) => [r.code, r]));
  let serviceFilter: ServiceId | "all" = "all";
  let selection: MapSelection = { level: "nation", unit: "prefecture" };
  let highlightCode: string | null = null;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
    .attr("role", "img")
    .attr("aria-label", "日本の電子契約サービス導入地図");

  // 斜線の塗り。g は描き直すので、その外に置く
  const hatches = svg
    .append("defs")
    .selectAll("pattern")
    .data(SERVICES.filter((s) => s.hatched))
    .join("pattern")
    .attr("id", (s) => `hatch-${s.id}`)
    .attr("patternUnits", "userSpaceOnUse")
    .attr("width", 7)
    .attr("height", 7)
    .attr("patternTransform", "rotate(45)");
  hatches.append("rect").attr("width", 7).attr("height", 7).attr("fill", HATCH_BASE);
  hatches.append("rect").attr("width", 3).attr("height", 7).attr("fill", (s) => s.color);

  const g = svg.append("g");
  const tooltipLayer = container;

  const resetButton = document.createElement("button");
  resetButton.type = "button";
  resetButton.className = "btn zoom-reset";
  resetButton.textContent = "拡大を戻す";
  resetButton.hidden = true;
  container.append(resetButton);

  // ホイールで拡大縮小、ドラッグで移動。等倍で下にスクロールした場合はページが送られる
  const zoom = d3
    .zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, 16])
    .translateExtent([[0, 0], [WIDTH, HEIGHT]])
    // わずかに手が動いてもクリックとして扱う
    .clickDistance(4)
    // タッチ操作は拾わない（指のスワイプはページのスクロールに使う）
    .touchable(() => false)
    .on("zoom", ({ transform }) => {
      g.attr("transform", transform.toString());
      // 拡大しても斜線の太さを変えない
      hatches.attr("patternTransform", `scale(${1 / transform.k}) rotate(45)`);
      resetButton.hidden = transform.k === 1;
    });
  // 1回目のクリックで表示が切り替わるので、ダブルクリックでの拡大は使わない
  svg.call(zoom).on("dblclick.zoom", null);
  resetButton.addEventListener("click", () => svg.call(zoom.transform, d3.zoomIdentity));

  function prefectureOf(props: Props | null): RecordRow | null {
    const name = props?.N03_001 || "";
    return records.find((r) => r.type === "prefecture" && r.name === name) || null;
  }

  function prefectureFill(props: Props | null): string {
    const pref = prefectureOf(props);
    // Color by prefectural gov adoption primarily
    if (pref && (serviceFilter === "all" || pref.service === serviceFilter)) {
      return colorFor(pref.code, byCode, serviceFilter);
    }
    // 未確認は県庁が未確認の県だけを示す（市区町村まで含めると、ほぼ全県が対象になる）
    if (serviceFilter === "unknown") return FILTERED_OUT;
    const maj = majorityService(props?.N03_001 || "", records, serviceFilter);
    if (serviceFilter !== "all" && maj !== serviceFilter) return FILTERED_OUT;
    return mapFill(SERVICE_MAP[maj]);
  }

  function municipalityFill(props: Props | null): string {
    return colorFor(props?.N03_007, byCode, serviceFilter);
  }

  function bindHover(regions: Regions, rowOf: (d: Area) => RecordRow | null) {
    regions
      .on("mouseenter", (event, d) => {
        const shape = (event.currentTarget as SVGPathElement).getAttribute("d");
        g.select("path.hover-line").attr("d", shape);
        onHover(rowOf(d), event);
      })
      .on("mousemove", (event, d) => onHover(rowOf(d), event))
      .on("mouseleave", () => {
        g.select("path.hover-line").attr("d", null);
        onHover(null);
      });
  }

  function bindPrefectures(regions: Regions) {
    regions.attr("fill", (d) => prefectureFill(d.properties));
    bindHover(regions, (d) => prefectureOf(d.properties));
    regions.on("click", (_event, d) => {
      const pref = prefectureOf(d.properties);
      if (!pref) return;
      const prefCode = pref.code.slice(0, 2);
      onSelect({ level: "prefecture", prefName: pref.name, prefCode });
    });
  }

  function bindMunicipalities(regions: Regions) {
    const rowOf = (d: Area) => byCode.get(d.properties?.N03_007 || "") || null;

    regions.attr("fill", (d) => municipalityFill(d.properties));
    bindHover(regions, rowOf);
    regions.on("click", (_event, d) => {
      const row = rowOf(d);
      if (!row) return;
      // 全国図では、その県の表示に移る
      if (selection.level === "nation") {
        const prefCode = row.code.slice(0, 2);
        onSelect({ level: "prefecture", prefName: row.prefecture, prefCode });
        return;
      }
      // scroll table to row via custom event
      container.dispatchEvent(
        new CustomEvent("focus-record", { detail: { code: row.code }, bubbles: true }),
      );
    });
  }

  /** 選択中の自治体を、塗りや境界線より上に重ねた線で囲む */
  function applyHighlight() {
    const shapes = g
      .selectAll<SVGPathElement, Area>("path.map-region")
      .filter((d) => !!highlightCode && d.properties?.N03_007 === highlightCode)
      .nodes()
      .map((node) => node.getAttribute("d"));
    g.select("path.selected-line").attr("d", shapes.join("") || null);
  }

  let renderSeq = 0;
  let renderedView = "";

  async function render() {
    const seq = ++renderSeq;
    const sel = selection;
    const allMunicipalities = sel.level === "nation" && sel.unit === "municipality";
    const byPrefecture = sel.level === "nation" && sel.unit === "prefecture";

    let urls: string[];
    if (sel.level === "prefecture") {
      urls = [municipalitiesUrl(sel.prefCode)];
    } else if (byPrefecture) {
      urls = [PREFECTURES_URL];
    } else {
      urls = records
        .filter((r) => r.type === "prefecture")
        .map((r) => municipalitiesUrl(r.code.slice(0, 2)));
    }
    const [topos, outlineTopo] = await Promise.all([
      Promise.all(urls.map(loadTopology)),
      allMunicipalities ? loadTopology(PREFECTURES_URL) : null,
    ]);
    // 読み込み中に表示が切り替わっていたら描かない
    if (seq !== renderSeq) return;

    const sources = topos.map((topo) => ({ topo, object: Object.values(topo.objects)[0] }));
    const areas = sources.flatMap(
      ({ topo, object }) =>
        (feature(topo, object) as FeatureCollection<Polygon | MultiPolygon, Props>).features,
    );
    const frames =
      sel.level === "nation" ? NATION_FRAMES : sel.prefCode === "13" ? TOKYO_FRAMES : FULL_FRAMES;

    // 隣り合う地域の境目だけを線にする（海岸線は含まないので、小さな島の色が潰れない）
    const key = byPrefecture ? "N03_001" : "N03_007";
    const fillOf = byPrefecture ? prefectureFill : municipalityFill;
    const isPale = (props: Props) =>
      [FILTERED_OUT, SERVICE_MAP.unknown.color].includes(fillOf(props));
    const bordersWhere = (accept: (a: Props, b: Props) => boolean) =>
      sources.flatMap(
        ({ topo, object }) =>
          mesh(topo, object, (a, b) => {
            const pa = (a as { properties: Props }).properties;
            const pb = (b as { properties: Props }).properties;
            return pa[key] !== pb[key] && accept(pa, pb);
          }).coordinates,
      );

    let borders: { className: string; lines: Position[][] }[];
    if (outlineTopo) {
      // 全市区町村: 市区町村の境は細い白線、その上に県境を濃い線で重ねる
      const outline = mesh(outlineTopo, Object.values(outlineTopo.objects)[0], (a, b) => a !== b);
      borders = [
        { className: "border-line fine", lines: bordersWhere(() => true) },
        { className: "border-line outline", lines: outline.coordinates },
      ];
    } else {
      // 塗りが淡い地域どうしの境目は、白だと見えないので灰色にする
      borders = [
        { className: "border-line", lines: bordersWhere((a, b) => !(isPale(a) && isPale(b))) },
        { className: "border-line pale", lines: bordersWhere((a, b) => isPale(a) && isPale(b)) },
      ];
    }

    // 表示する範囲が変わったら等倍に戻す（絞り込みの変更では拡大したままにする）
    const view = sel.level === "prefecture" ? sel.prefCode : sel.unit;
    if (view !== renderedView) {
      svg.call(zoom.transform, d3.zoomIdentity);
      renderedView = view;
    }

    g.selectAll("*").remove();
    for (const frame of frames) {
      const features = clipToFrame(areas, frame);
      if (!features.length) continue;
      const projection = d3
        .geoMercator()
        .fitExtent(frame.extent, { type: "FeatureCollection", features });
      const path = d3.geoPath(projection);
      const layer = g.append("g");

      if (frame.label) {
        const [[x0, y0], [x1, y1]] = frame.extent;
        layer
          .append("rect")
          .attr("class", "inset-box")
          .attr("x", x0 - 8)
          .attr("y", y0 - 36)
          .attr("width", x1 - x0 + 16)
          .attr("height", y1 - y0 + 44)
          .attr("rx", 8);
        layer
          .append("text")
          .attr("class", "inset-label")
          .attr("x", x0 + 4)
          .attr("y", y0 - 8)
          .text(frame.label);
      }

      const regions = layer
        .selectAll<SVGPathElement, Area>("path")
        .data(features)
        .join("path")
        .attr("d", path)
        .attr("class", "map-region");

      if (byPrefecture) bindPrefectures(regions);
      else bindMunicipalities(regions);

      for (const { className, lines } of borders) {
        const coordinates = lines.filter((line) => isInFrame(line, frame));
        layer
          .append("path")
          .attr("class", className)
          .attr("d", path({ type: "MultiLineString", coordinates }));
      }
    }

    g.append("path").attr("class", "selected-line");
    g.append("path").attr("class", "hover-line");
    applyHighlight();
  }

  void render();

  return {
    async setSelection(sel) {
      selection = sel;
      await render();
    },
    setFilter(service) {
      serviceFilter = service;
      void render();
    },
    highlight(code) {
      highlightCode = code;
      applyHighlight();
    },
    destroy() {
      svg.remove();
      resetButton.remove();
      void tooltipLayer;
    },
  };
}
