import "./style.css";
import { loadRecords } from "./data";
import { createMap, type MapSelection } from "./map";
import { COLLECTION_DATE, SERVICE_MAP, SERVICES, type ServiceId } from "./services";
import type { RecordRow } from "./types";

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <header class="site-header">
    <h1 class="brand">自治体電子契約サービス勢力図</h1>
    <p class="lede">
      都道府県・市区町村が導入する電子契約サービスを、公開情報に基づき地図で可視化します。
      都道府県をクリックすると市区町村単位にドリルダウンできます。
    </p>
    <p class="disclaimer">
      本サイトの掲載内容は、ベンダー公表資料・プレスリリース・自治体公式サイトなど
      <strong>公開情報（収集日: ${COLLECTION_DATE}）</strong>に基づく独自整理です。
      導入の有無・契約内容・運用開始日を保証するものではありません。未確認の自治体は「未確認/未導入」として表示しています。
    </p>
  </header>

  <div class="layout">
    <section class="panel map-panel">
      <div class="map-toolbar">
        <div class="crumb" id="crumb"><strong>全国</strong>（都道府県ビュー）</div>
        <button class="btn" id="btn-back" type="button" disabled>全国に戻る</button>
      </div>
      <div id="map"></div>
    </section>

    <aside class="side">
      <section class="panel">
        <h2>凡例・件数</h2>
        <div class="stats" id="stats"></div>
        <div class="legend" id="legend" style="margin-top:0.85rem"></div>
      </section>

      <section class="panel">
        <h2>フィルタ</h2>
        <div class="filters">
          <div class="field">
            <label for="filter-service">サービス</label>
            <select id="filter-service">
              <option value="all">すべて</option>
              ${SERVICES.map((s) => `<option value="${s.id}">${s.label}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="filter-pref">都道府県</label>
            <select id="filter-pref">
              <option value="all">すべて</option>
            </select>
          </div>
          <div class="field">
            <label for="search">自治体名検索</label>
            <input id="search" type="search" placeholder="例: 茅ヶ崎、甲府、室蘭" />
          </div>
        </div>
      </section>

      <section class="panel">
        <h2>シェア（確認済み）</h2>
        <div class="charts">
          <div class="chart-block">
            <h3>件数バー</h3>
            <div class="bar-list" id="bars"></div>
          </div>
          <div class="chart-block">
            <h3>構成比</h3>
            <div class="pie-wrap">
              <div id="pie"></div>
              <div class="legend" id="pie-legend"></div>
            </div>
          </div>
        </div>
      </section>
    </aside>
  </div>

  <section class="panel table-panel">
    <div class="table-head">
      <h2 style="margin:0">自治体一覧</h2>
      <div class="crumb" id="table-count"></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th data-key="name">自治体</th>
            <th data-key="prefecture">都道府県</th>
            <th data-key="service">サービス</th>
            <th data-key="adopted_on">導入時期</th>
            <th data-key="source_url">出典</th>
          </tr>
        </thead>
        <tbody id="tbody"></tbody>
      </table>
    </div>
  </section>

  <footer class="site-footer">
    <p>
      境界データ: 国土交通省「国土数値情報（行政区域データ）」を
      <a href="https://github.com/ricewin/simplify-japan-geojson" target="_blank" rel="noreferrer">ricewin/simplify-japan-geojson</a>
      にて簡略化した TopoJSON を利用（出典表示義務あり）。
    </p>
    <p>データ追記・修正は <code>web/public/data/adoptions.csv</code> を編集してください（全国地方公共団体コードキー）。</p>
  </footer>
  <div class="tooltip" id="tooltip"></div>
`;

function countByService(rows: RecordRow[], includeUnknown = true) {
  const counts = new Map<ServiceId, number>();
  for (const s of SERVICES) counts.set(s.id, 0);
  for (const r of rows) {
    if (!includeUnknown && r.service === "unknown") continue;
    counts.set(r.service, (counts.get(r.service) || 0) + 1);
  }
  return counts;
}

function renderLegend(el: HTMLElement, counts: Map<ServiceId, number>, total: number) {
  el.innerHTML = SERVICES.map((s) => {
    const n = counts.get(s.id) || 0;
    const pct = total ? ((n / total) * 100).toFixed(1) : "0.0";
    return `<div class="legend-item">
      <span class="swatch" style="background:${s.color}"></span>
      <span>${s.label}${s.vendor ? `（${s.vendor}）` : ""}</span>
      <span>${n} / ${pct}%</span>
    </div>`;
  }).join("");
}

function renderBars(el: HTMLElement, counts: Map<ServiceId, number>) {
  const verified = SERVICES.filter((s) => s.id !== "unknown");
  const max = Math.max(1, ...verified.map((s) => counts.get(s.id) || 0));
  el.innerHTML = verified
    .map((s) => {
      const n = counts.get(s.id) || 0;
      const w = (n / max) * 100;
      return `<div class="bar-row">
        <span>${s.label}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${w}%;background:${s.color}"></div></div>
        <span>${n}</span>
      </div>`;
    })
    .join("");
}

function renderPie(el: HTMLElement, legendEl: HTMLElement, counts: Map<ServiceId, number>) {
  const items = SERVICES.filter((s) => s.id !== "unknown" && (counts.get(s.id) || 0) > 0);
  const total = items.reduce((a, s) => a + (counts.get(s.id) || 0), 0) || 1;
  let angle = -Math.PI / 2;
  const cx = 70;
  const cy = 70;
  const r = 62;
  const paths: string[] = [];
  for (const s of items) {
    const n = counts.get(s.id) || 0;
    const sweep = (n / total) * Math.PI * 2;
    const x1 = cx + r * Math.cos(angle);
    const y1 = cy + r * Math.sin(angle);
    angle += sweep;
    const x2 = cx + r * Math.cos(angle);
    const y2 = cy + r * Math.sin(angle);
    const large = sweep > Math.PI ? 1 : 0;
    paths.push(
      `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z" fill="${s.color}" stroke="#fff" stroke-width="1"/>`,
    );
  }
  if (!items.length) {
    paths.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${SERVICE_MAP.unknown.color}"/>`);
  }
  el.innerHTML = `<svg viewBox="0 0 140 140" aria-hidden="true">${paths.join("")}</svg>`;
  legendEl.innerHTML = items
    .map((s) => {
      const n = counts.get(s.id) || 0;
      return `<div class="legend-item"><span class="swatch" style="background:${s.color}"></span><span>${s.label}</span><span>${n}</span></div>`;
    })
    .join("");
}

async function boot() {
  const records = await loadRecords();
  const prefs = [...new Set(records.map((r) => r.prefecture))].sort((a, b) =>
    a.localeCompare(b, "ja"),
  );

  const prefSelect = document.querySelector<HTMLSelectElement>("#filter-pref")!;
  prefSelect.innerHTML += prefs.map((p) => `<option value="${p}">${p}</option>`).join("");

  const serviceSelect = document.querySelector<HTMLSelectElement>("#filter-service")!;
  const searchInput = document.querySelector<HTMLInputElement>("#search")!;
  const tbody = document.querySelector<HTMLTableElement>("#tbody")!;
  const tooltip = document.querySelector<HTMLDivElement>("#tooltip")!;
  const btnBack = document.querySelector<HTMLButtonElement>("#btn-back")!;
  const crumb = document.querySelector<HTMLDivElement>("#crumb")!;
  const tableCount = document.querySelector<HTMLDivElement>("#table-count")!;
  const statsEl = document.querySelector<HTMLDivElement>("#stats")!;
  const legendEl = document.querySelector<HTMLDivElement>("#legend")!;
  const barsEl = document.querySelector<HTMLDivElement>("#bars")!;
  const pieEl = document.querySelector<HTMLDivElement>("#pie")!;
  const pieLegendEl = document.querySelector<HTMLDivElement>("#pie-legend")!;

  let selection: MapSelection = { level: "nation" };
  let sortKey: keyof RecordRow = "code";
  let sortAsc = true;
  let activeCode: string | null = null;

  const map = createMap(
    document.querySelector("#map")!,
    records,
    (sel) => {
      selection = sel;
      if (sel.level === "prefecture") {
        prefSelect.value = sel.prefName;
        crumb.innerHTML = `<strong>${sel.prefName}</strong>（市区町村ビュー）`;
        btnBack.disabled = false;
      }
      void map.setSelection(sel);
      renderTable();
    },
    (row, event) => {
      if (!row || !event) {
        tooltip.classList.remove("visible");
        return;
      }
      const svc = SERVICE_MAP[row.service];
      tooltip.innerHTML = `<strong>${row.name}</strong><br>${row.prefecture}<br>${svc.label}${
        row.adopted_on ? `<br>導入: ${row.adopted_on}` : ""
      }`;
      tooltip.style.left = `${Math.min(window.innerWidth - 220, event.clientX + 14)}px`;
      tooltip.style.top = `${Math.min(window.innerHeight - 80, event.clientY + 14)}px`;
      tooltip.classList.add("visible");
    },
  );

  function filtered(): RecordRow[] {
    const service = serviceSelect.value as ServiceId | "all";
    const pref = prefSelect.value;
    const q = searchInput.value.trim();
    return records.filter((r) => {
      if (service !== "all" && r.service !== service) return false;
      if (pref !== "all" && r.prefecture !== pref) return false;
      if (selection.level === "prefecture" && r.prefecture !== selection.prefName) return false;
      if (q && !`${r.name}${r.prefecture}`.includes(q)) return false;
      return true;
    });
  }

  function updateCharts() {
    const prefName = selection.level === "prefecture" ? selection.prefName : null;
    const scope = prefName
      ? records.filter((r) => r.prefecture === prefName)
      : records;
    const allCounts = countByService(scope, true);
    const verifiedCounts = countByService(scope, false);
    const total = scope.length;
    const verified = scope.filter((r) => r.verified).length;
    const unknown = total - verified;

    statsEl.innerHTML = `
      <div class="stat"><div class="n">${total}</div><div class="l">対象自治体</div></div>
      <div class="stat"><div class="n">${verified}</div><div class="l">確認済み</div></div>
      <div class="stat"><div class="n">${unknown}</div><div class="l">未確認</div></div>
    `;
    renderLegend(legendEl, allCounts, total);
    renderBars(barsEl, verifiedCounts);
    renderPie(pieEl, pieLegendEl, verifiedCounts);
  }

  function renderTable() {
    const rows = filtered().sort((a, b) => {
      const av = String(a[sortKey] ?? "");
      const bv = String(b[sortKey] ?? "");
      const cmp = av.localeCompare(bv, "ja");
      return sortAsc ? cmp : -cmp;
    });

    tableCount.textContent = `${rows.length} 件表示`;
    tbody.innerHTML = rows
      .slice(0, 500)
      .map((r) => {
        const svc = SERVICE_MAP[r.service];
        const src = r.source_url
          ? `<a href="${r.source_url}" target="_blank" rel="noreferrer">出典</a>`
          : "—";
        return `<tr data-code="${r.code}" class="${activeCode === r.code ? "active" : ""}">
          <td>${r.name}</td>
          <td>${r.prefecture}</td>
          <td><span class="service-pill"><i style="background:${svc.color}"></i>${svc.label}</span></td>
          <td>${r.adopted_on || "—"}</td>
          <td>${src}</td>
        </tr>`;
      })
      .join("");

    if (rows.length > 500) {
      tbody.innerHTML += `<tr><td colspan="5">表示上限 500 件のため省略しています。検索・フィルタで絞り込んでください。</td></tr>`;
    }

    updateCharts();
  }

  btnBack.addEventListener("click", () => {
    selection = { level: "nation" };
    prefSelect.value = "all";
    crumb.innerHTML = `<strong>全国</strong>（都道府県ビュー）`;
    btnBack.disabled = true;
    void map.setSelection(selection);
    renderTable();
  });

  serviceSelect.addEventListener("change", () => {
    map.setFilter(serviceSelect.value as ServiceId | "all");
    renderTable();
  });

  prefSelect.addEventListener("change", () => {
    const pref = prefSelect.value;
    if (pref === "all") {
      selection = { level: "nation" };
      crumb.innerHTML = `<strong>全国</strong>（都道府県ビュー）`;
      btnBack.disabled = true;
      void map.setSelection(selection);
    } else {
      const prefRow = records.find((r) => r.type === "prefecture" && r.name === pref);
      if (prefRow) {
        selection = {
          level: "prefecture",
          prefName: pref,
          prefCode: prefRow.code.slice(0, 2),
        };
        crumb.innerHTML = `<strong>${pref}</strong>（市区町村ビュー）`;
        btnBack.disabled = false;
        void map.setSelection(selection);
      }
    }
    renderTable();
  });

  searchInput.addEventListener("input", () => renderTable());

  document.querySelectorAll<HTMLTableCellElement>("th[data-key]").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.key as keyof RecordRow;
      if (sortKey === key) sortAsc = !sortAsc;
      else {
        sortKey = key;
        sortAsc = true;
      }
      renderTable();
    });
  });

  tbody.addEventListener("click", (e) => {
    const tr = (e.target as HTMLElement).closest("tr");
    if (!tr?.dataset.code) return;
    activeCode = tr.dataset.code;
    map.highlight(activeCode);
    renderTable();
  });

  document.querySelector(".map-panel")!.addEventListener("focus-record", ((e: CustomEvent) => {
    activeCode = e.detail.code;
    map.highlight(activeCode);
    renderTable();
    const row = tbody.querySelector(`tr[data-code="${activeCode}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }) as EventListener);

  renderTable();
}

boot().catch((err) => {
  app.innerHTML = `<p style="padding:2rem">読み込みに失敗しました: ${String(err)}</p>`;
});
