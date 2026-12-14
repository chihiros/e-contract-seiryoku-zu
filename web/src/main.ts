import "./style.css";
import { loadRecords } from "./data";
import { createMap, mapNote, type MapSelection, type NationUnit } from "./map";
import { COLLECTION_DATE, SERVICE_MAP, SERVICES, swatchBackground, type ServiceId } from "./services";
import type { RecordRow } from "./types";

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <header class="site-header">
    <div class="title-row">
      <h1 class="brand">自治体<wbr>電子契約<wbr>サービス<wbr>勢力図</h1>
      <p class="edition">${COLLECTION_DATE} 時点</p>
    </div>
    <p class="lede">
      都道府県・市区町村が導入する電子契約サービスを、公開情報に基づき地図で可視化します。都道府県をクリックすると市区町村単位にドリルダウンできます。
    </p>
    <p class="disclaimer">
      本サイトの掲載内容は、ベンダー公表資料・プレスリリース・自治体公式サイトなど<strong>公開情報（収集日: ${COLLECTION_DATE}）</strong>に基づく独自整理です。導入の有無・契約内容・運用開始日を保証するものではありません。公募や導入予定などが確認できた自治体は「導入検討・調達中」、何も確認できていない自治体は「未確認/未導入」として表示しています。
    </p>
  </header>

  <div class="filters" role="group" aria-label="絞り込み">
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

  <div class="layout">
    <section class="panel map-panel">
      <div class="map-toolbar">
        <div class="crumb" id="crumb"><strong>全国</strong>（都道府県ビュー）</div>
        <div class="toolbar-actions">
          <div class="segmented" id="unit-toggle" role="group" aria-label="全国図の表示単位">
            <button type="button" data-unit="prefecture" aria-pressed="true">都道府県</button>
            <button type="button" data-unit="municipality" aria-pressed="false">市区町村</button>
          </div>
          <button class="btn" id="btn-back" type="button" disabled>全国に戻る</button>
        </div>
      </div>
      <div id="map"></div>
      <p class="note" id="map-note"></p>
    </section>

    <aside class="panel side">
      <div class="stats" id="stats"></div>
      <section>
        <div class="list-head">
          <h2>サービス別の件数<small id="scope"></small></h2>
          <span>件数</span>
          <span>シェア</span>
        </div>
        <div id="services"></div>
        <p class="note">行を押すと地図と一覧をそのサービスに絞り込みます。もう一度押すと解除します。</p>
        <p class="note">シェアは導入を確認できた自治体に占める割合です（検討・調達中は含みません）。</p>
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
            <th data-key="name"><button type="button">自治体</button></th>
            <th data-key="prefecture"><button type="button">都道府県</button></th>
            <th data-key="service"><button type="button">サービス</button></th>
            <th data-key="adopted_on"><button type="button">導入時期</button></th>
            <th data-key="source_url"><button type="button">出典</button></th>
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
  </footer>
  <div class="tooltip" id="tooltip"></div>
`;

const formatCount = (n: number) => n.toLocaleString("ja-JP");

/** サービス名。導入前の行には段階を添える */
const serviceLabel = (r: RecordRow) =>
  `${SERVICE_MAP[r.service].label}${r.stage ? `（${r.stage}）` : ""}`;

/** 導入時期がまだ先の行。サービスが決まっていても、始まるまでは「予定」と添える */
const isScheduled = (r: RecordRow) =>
  r.service === "planned" || r.adopted_on > COLLECTION_DATE.slice(0, 7);

function countByService(rows: RecordRow[]) {
  const counts = new Map<ServiceId, number>();
  for (const s of SERVICES) counts.set(s.id, 0);
  for (const r of rows) counts.set(r.service, (counts.get(r.service) || 0) + 1);
  return counts;
}

/** 導入を確認できた（サービスを使っている）行か */
const isAdopted = (r: RecordRow) => r.service !== "unknown" && r.service !== "planned";

/**
 * 地図の凡例を兼ねたサービス別の一覧。シェアの分母は導入を確認できた自治体数。
 * 行はサービスの絞り込みを切り替えるボタンになっている
 */
function renderServiceList(
  el: HTMLElement,
  counts: Map<ServiceId, number>,
  adopted: number,
  selected: ServiceId | "all",
) {
  const count = (id: ServiceId) => counts.get(id) || 0;
  const named = SERVICES.filter((s) => s.id !== "unknown" && s.id !== "planned");
  // 選択中のサービスは、0件でも解除できるように行を残す
  const used = named
    .filter((s) => count(s.id) > 0 || s.id === selected)
    .sort((a, b) => Number(a.id === "other") - Number(b.id === "other") || count(b.id) - count(a.id));
  const unused = named.filter((s) => !used.includes(s));
  const open = (id: ServiceId) =>
    `<button type="button" class="svc-row" data-service="${id}" aria-pressed="${id === selected}">`;

  const rows = used.map((s) => {
    const share = adopted ? (count(s.id) / adopted) * 100 : 0;
    return `${open(s.id)}
      <span class="swatch" style="background:${swatchBackground(s)}"></span>
      <span class="svc-name">${s.label}${s.vendor ? `<small>${s.vendor}</small>` : ""}</span>
      <span class="num">${formatCount(count(s.id))}</span>
      <span class="num">${share.toFixed(1)}%</span>
      <span class="svc-bar"><i style="width:${share}%;background:${swatchBackground(s)}"></i></span>
    </button>`;
  });

  // 導入前の行と未確認の行は、シェアの対象外
  for (const id of ["planned", "unknown"] as const) {
    if (id === "planned" && !count(id) && selected !== id) continue;
    const s = SERVICE_MAP[id];
    rows.push(`${open(id)}
      <span class="swatch" style="background:${swatchBackground(s)}"></span>
      <span class="svc-name">${s.label}</span>
      <span class="num">${formatCount(count(id))}</span>
      <span class="num">—</span>
    </button>`);
  }

  if (unused.length) {
    rows.push(`<p class="note svc-rest">0件: ${unused.map((s) => s.label).join("、")}</p>`);
  }
  el.innerHTML = rows.join("");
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
  const servicesEl = document.querySelector<HTMLDivElement>("#services")!;
  const scopeEl = document.querySelector<HTMLElement>("#scope")!;
  const noteEl = document.querySelector<HTMLParagraphElement>("#map-note")!;
  const unitToggle = document.querySelector<HTMLDivElement>("#unit-toggle")!;
  const unitButtons = unitToggle.querySelectorAll<HTMLButtonElement>("button[data-unit]");

  let selection: MapSelection = { level: "nation", unit: "prefecture" };
  let sortKey: keyof RecordRow = "code";
  let sortAsc = true;
  let activeCode: string | null = null;

  const siteTitle = document.title;

  const map = createMap(
    document.querySelector("#map")!,
    records,
    (sel) => navigate(sel),
    (row, event) => {
      if (!row || !event) {
        tooltip.classList.remove("visible");
        return;
      }
      tooltip.innerHTML = `<strong>${row.name}</strong><br>${row.prefecture}<br>${serviceLabel(row)}${
        row.adopted_on ? `<br>${isScheduled(row) ? "予定" : "導入"}: ${row.adopted_on}` : ""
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

  function updateSummary() {
    const prefName = selection.level === "prefecture" ? selection.prefName : null;
    const scope = prefName
      ? records.filter((r) => r.prefecture === prefName)
      : records;
    const total = scope.length;
    const adopted = scope.filter(isAdopted).length;
    const planned = scope.filter((r) => r.service === "planned").length;

    statsEl.innerHTML = [
      [total, "対象自治体"],
      [adopted, "導入確認"],
      [planned, "検討・調達中"],
      [total - adopted - planned, "未確認"],
    ]
      .map(([n, label]) => `<div class="stat"><div class="n">${formatCount(Number(n))}</div><div class="l">${label}</div></div>`)
      .join("");
    scopeEl.textContent = prefName ?? "全国";
    noteEl.textContent = mapNote(selection, serviceSelect.value as ServiceId | "all");
    renderServiceList(
      servicesEl,
      countByService(scope),
      adopted,
      serviceSelect.value as ServiceId | "all",
    );
  }

  function renderTable() {
    const rows = filtered().sort((a, b) => {
      const av = String(a[sortKey] ?? "");
      const bv = String(b[sortKey] ?? "");
      const cmp = av.localeCompare(bv, "ja");
      return sortAsc ? cmp : -cmp;
    });

    tableCount.textContent = `${formatCount(rows.length)} 件表示`;
    document.querySelectorAll<HTMLTableCellElement>("th[data-key]").forEach((th) => {
      const order = sortAsc ? "ascending" : "descending";
      th.setAttribute("aria-sort", th.dataset.key === sortKey ? order : "none");
    });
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
          <td><span class="service-pill"><i style="background:${swatchBackground(svc)}"></i>${serviceLabel(r)}</span></td>
          <td>${r.adopted_on ? `${r.adopted_on}${isScheduled(r) ? " 予定" : ""}` : "—"}</td>
          <td>${src}</td>
        </tr>`;
      })
      .join("");

    if (rows.length > 500) {
      tbody.innerHTML += `<tr><td colspan="5">表示上限 500 件のため省略しています。検索・フィルタで絞り込んでください。</td></tr>`;
    }

    updateSummary();
  }

  function unitFromUrl(): NationUnit {
    const view = new URLSearchParams(location.search).get("view");
    return view === "municipality" ? "municipality" : "prefecture";
  }

  function selectionFor(prefRow: RecordRow | undefined): MapSelection {
    return prefRow
      ? { level: "prefecture", prefName: prefRow.name, prefCode: prefRow.code.slice(0, 2) }
      : { level: "nation", unit: unitFromUrl() };
  }

  /** URL の ?pref=13 のような都道府県コードから表示範囲を決める */
  function selectionFromUrl(): MapSelection {
    const code = new URLSearchParams(location.search).get("pref");
    return selectionFor(records.find((r) => r.type === "prefecture" && r.code === `${code}000`));
  }

  function urlFor(sel: MapSelection): string {
    const url = new URL(location.href);
    if (sel.level === "prefecture") {
      // view は残して、全国に戻るときの表示単位にする
      url.searchParams.set("pref", sel.prefCode);
    } else {
      url.searchParams.delete("pref");
      if (sel.unit === "municipality") url.searchParams.set("view", sel.unit);
      else url.searchParams.delete("view");
    }
    return url.pathname + url.search + url.hash;
  }

  /** 画面の表示範囲を切り替える。履歴は変えないので、利用者の操作からは navigate を使う */
  function showSelection(sel: MapSelection) {
    selection = sel;
    const prefName = sel.level === "prefecture" ? sel.prefName : null;
    prefSelect.value = prefName ?? "all";
    const allMunicipalities = sel.level === "nation" && sel.unit === "municipality";
    crumb.innerHTML = prefName
      ? `<strong>${prefName}</strong>（市区町村ビュー）`
      : `<strong>全国</strong>（${allMunicipalities ? "市区町村" : "都道府県"}ビュー）`;
    btnBack.disabled = !prefName;
    unitToggle.hidden = !!prefName;
    unitButtons.forEach((button) => {
      const pressed = sel.level === "nation" && button.dataset.unit === sel.unit;
      button.setAttribute("aria-pressed", String(pressed));
    });
    // 戻る・進むの履歴一覧で見分けられるようにする
    const pageName = prefName ?? (allMunicipalities ? "全市区町村" : null);
    document.title = pageName ? `${pageName} | ${siteTitle}` : siteTitle;
    tooltip.classList.remove("visible");
    void map.setSelection(sel);
    renderTable();
  }

  function navigate(sel: MapSelection) {
    const url = urlFor(sel);
    if (url !== location.pathname + location.search + location.hash) {
      history.pushState(null, "", url);
    }
    showSelection(sel);
  }

  window.addEventListener("popstate", () => showSelection(selectionFromUrl()));

  btnBack.addEventListener("click", () => navigate(selectionFor(undefined)));

  unitButtons.forEach((button) => {
    button.addEventListener("click", () => {
      navigate({ level: "nation", unit: button.dataset.unit as NationUnit });
    });
  });

  function applyServiceFilter() {
    map.setFilter(serviceSelect.value as ServiceId | "all");
    renderTable();
  }

  serviceSelect.addEventListener("change", applyServiceFilter);

  servicesEl.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-service]");
    if (!row) return;
    const id = row.dataset.service!;
    const focused = document.activeElement === row;
    // もう一度押すと解除する
    serviceSelect.value = serviceSelect.value === id ? "all" : id;
    applyServiceFilter();
    // 一覧は描き直されるので、キーボード操作の位置を戻す
    if (focused) {
      servicesEl.querySelector<HTMLButtonElement>(`[data-service="${id}"]`)?.focus({ preventScroll: true });
    }
  });

  prefSelect.addEventListener("change", () => {
    const name = prefSelect.value;
    navigate(selectionFor(records.find((r) => r.type === "prefecture" && r.name === name)));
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

  // 共有された URL を開いた場合はその県を表示する。無効な指定は URL から取り除く
  const initial = selectionFromUrl();
  history.replaceState(null, "", urlFor(initial));
  showSelection(initial);
}

boot().catch((err) => {
  app.innerHTML = `<p style="padding:2rem">読み込みに失敗しました: ${String(err)}</p>`;
});
