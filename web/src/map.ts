import * as d3 from "d3";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { RecordRow } from "./types";
import { SERVICE_MAP, type ServiceId } from "./services";

type Props = {
  N03_001?: string;
  N03_003?: string;
  N03_004?: string;
  N03_007?: string;
};

export type MapSelection =
  | { level: "nation" }
  | { level: "prefecture"; prefName: string; prefCode: string };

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
    return "#ECEAE4";
  }
  return SERVICE_MAP[service].color;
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
  let selection: MapSelection = { level: "nation" };
  let highlightCode: string | null = null;

  const width = 720;
  const height = 820;

  const svg = d3
    .select(container)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", "日本の電子契約サービス導入地図");

  const g = svg.append("g");
  const tooltipLayer = container;

  async function render() {
    g.selectAll("*").remove();

    if (selection.level === "nation") {
      const topo = (await (await fetch("/geo/prefectures-only.topojson")).json()) as Topology<
        Record<string, GeometryCollection<Props>>
      >;
      const objectKey = Object.keys(topo.objects)[0];
      const geo = feature(topo, topo.objects[objectKey]);
      const projection = d3.geoMercator().fitSize([width - 40, height - 40], geo);
      const path = d3.geoPath(projection);

      g.selectAll("path")
        .data(geo.features)
        .join("path")
        .attr("d", path as any)
        .attr("class", "map-region")
        .attr("fill", (d) => {
          const name = d.properties?.N03_001 || "";
          const pref = records.find((r) => r.type === "prefecture" && r.name === name);
          const code = pref?.code;
          // Color by prefectural gov adoption primarily
          if (code) {
            const c = colorFor(code, byCode, serviceFilter);
            if (serviceFilter === "all" || (pref && pref.service === serviceFilter)) return c;
          }
          const maj = majorityService(name, records, serviceFilter);
          if (serviceFilter !== "all" && maj !== serviceFilter) return "#ECEAE4";
          return SERVICE_MAP[maj].color;
        })
        .attr("stroke", "#2A2A28")
        .attr("stroke-width", 0.6)
        .style("cursor", "pointer")
        .on("mouseenter", (event, d) => {
          const name = d.properties?.N03_001 || "";
          const row = records.find((r) => r.type === "prefecture" && r.name === name) || null;
          d3.select(event.currentTarget as SVGPathElement).attr("stroke-width", 1.6);
          onHover(row, event);
        })
        .on("mousemove", (event, d) => {
          const name = d.properties?.N03_001 || "";
          const row = records.find((r) => r.type === "prefecture" && r.name === name) || null;
          onHover(row, event);
        })
        .on("mouseleave", (event) => {
          d3.select(event.currentTarget as SVGPathElement).attr("stroke-width", 0.6);
          onHover(null);
        })
        .on("click", (_event, d) => {
          const name = d.properties?.N03_001 || "";
          const pref = records.find((r) => r.type === "prefecture" && r.name === name);
          if (!pref) return;
          const prefCode = pref.code.slice(0, 2);
          onSelect({ level: "prefecture", prefName: name, prefCode });
        });

      // Offset Okinawa / small islands visually stays as-is in mercator fit
    } else {
      const topo = (await (
        await fetch(`/geo/municipalities/${selection.prefCode}.topojson`)
      ).json()) as Topology<Record<string, GeometryCollection<Props>>>;
      const objectKey = Object.keys(topo.objects)[0];
      const geo = feature(topo, topo.objects[objectKey]);
      const projection = d3.geoMercator().fitSize([width - 40, height - 40], geo);
      const path = d3.geoPath(projection);

      g.selectAll("path")
        .data(geo.features)
        .join("path")
        .attr("d", path as any)
        .attr("class", "map-region")
        .attr("data-code", (d) => d.properties?.N03_007 || "")
        .attr("fill", (d) => colorFor(d.properties?.N03_007, byCode, serviceFilter))
        .attr("stroke", (d) =>
          highlightCode && d.properties?.N03_007 === highlightCode ? "#111" : "#2A2A28",
        )
        .attr("stroke-width", (d) =>
          highlightCode && d.properties?.N03_007 === highlightCode ? 2 : 0.45,
        )
        .style("cursor", "pointer")
        .on("mouseenter", (event, d) => {
          const code = d.properties?.N03_007;
          const row = code ? byCode.get(code) || null : null;
          d3.select(event.currentTarget as SVGPathElement).attr("stroke-width", 1.4);
          onHover(row, event);
        })
        .on("mousemove", (event, d) => {
          const code = d.properties?.N03_007;
          const row = code ? byCode.get(code) || null : null;
          onHover(row, event);
        })
        .on("mouseleave", (event) => {
          const code = (event.currentTarget as SVGPathElement).dataset.code;
          d3.select(event.currentTarget as SVGPathElement).attr(
            "stroke-width",
            highlightCode && code === highlightCode ? 2 : 0.45,
          );
          onHover(null);
        })
        .on("click", (_event, d) => {
          const code = d.properties?.N03_007;
          if (!code) return;
          const row = byCode.get(code);
          if (!row) return;
          // scroll table to row via custom event
          container.dispatchEvent(
            new CustomEvent("focus-record", { detail: { code }, bubbles: true }),
          );
        });
    }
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
      if (selection.level === "prefecture") {
        g.selectAll<SVGPathElement, any>("path").attr("stroke-width", (d) =>
          code && d.properties?.N03_007 === code ? 2 : 0.45,
        );
      }
    },
    destroy() {
      svg.remove();
      void tooltipLayer;
    },
  };
}
