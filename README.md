# 自治体電子契約サービス勢力図

日本の都道府県・市区町村が導入する電子契約サービスを、公開情報に基づき地図で可視化する静的サイトです。

## 起動方法

```bash
cd web
npm install
npm run dev
```

本番ビルド:

```bash
cd web
npm run build
npm run preview
```

UI はすべて日本語です。サーバー側の処理は不要です（静的配信のみ）。

## 機能

- 都道府県ビューの日本地図（導入サービスで着色）
- 都道府県クリックで市区町村境界へのドリルダウン
- 凡例・確認済み件数・シェア（バー／円）
- 導入検討・調達中の自治体を斜線で表示
- サービス／都道府県フィルタ、自治体名検索
- ソート可能な一覧表（自治体・都道府県・サービス・導入時期・出典リンク）
- 収集日時点の公開情報である旨の免責表示

## データ形式

編集用の主ファイルは `web/public/data/adoptions.csv` です。キーは **全国地方公共団体コード相当の 5 桁コード**（TopoJSON の `N03_007` と揃えた値。都道府県は `XX000`）です。

| 列 | 必須 | 説明 |
| --- | --- | --- |
| `code` | Yes | 団体コード（例: 東京都庁 `13000`、茅ヶ崎市 `14207`） |
| `prefecture` | Yes | 都道府県名 |
| `name` | Yes | 自治体名（都道府県庁は都道府県名と同じ） |
| `service` | Yes | サービス ID（下記） |
| `adopted_on` | No | 導入開始年月（分かる場合。`YYYY-MM` 推奨） |
| `source_url` | Yes | 根拠となる公開ページ URL |
| `notes` | No | 補足 |
| `stage` | `planned` のみ | `公募・入札中` / `導入予定` / `実証中` / `検討中` |

### service ID

| ID | 表示名 |
| --- | --- |
| `cloudsign` | クラウドサイン（弁護士ドットコム） |
| `gmosign` | GMOサイン |
| `freee` | freeeサイン |
| `moneyforward` | マネーフォワード クラウド契約 |
| `docusign` | ドキュサイン |
| `adobe` | Adobe Acrobat Sign |
| `wansign` | WAN-Sign |
| `paperlogic` | paperlogic電子契約 |
| `btob` | BtoBプラットフォーム 契約書 |
| `other` | その他 |
| `unnamed` | 導入済み（サービス名不明） |
| `planned` | 導入検討・調達中（シェアと導入確認の件数には含めない） |
| `unknown` | 未確認/未導入（CSV に無い団体は自動でこれ） |

- `planned`: 公募・入札の告知、導入予定の公表、計画書の記載などがあり、使うサービスがまだ決まっていない（公表されていない）自治体。サービスが決まったら、開始前でもそのサービスの ID にして `notes` に開始前であることを書きます。共同調達の参加自治体に名前があっても、契約の対象にまだ入っていなければ `planned` のままです
- `unnamed`: 電子契約を使っていることは確認できるが、ページにも添付資料にもサービス名がない自治体
- 議会の電子署名、処分通知の電子署名、電子請求は、電子契約の導入に数えません

自治体マスタは `web/public/data/municipalities.json`（地図データから生成）です。CSV に無い自治体はすべて `未確認/未導入` として表示されます。**未確認のまま推測で埋めないでください。**

## シードデータの収集状況（2026-12-14）

- **CSV の掲載数: 630**（導入を確認 616、導入検討・調達中 14。`notes` に「要確認」と記した 35 件を含む）
- マスタ上の団体数: 1,794（都道府県 47 + 市区町村 1,747）
- 未確認: CSV 未掲載の 1,164 団体（地図上は灰色）。**未掲載は「導入していない」という意味ではありません**

### サービス別

| サービス | 件数 |
| --- | --- |
| クラウドサイン | 386 |
| GMOサイン | 212 |
| WAN-Sign | 4 |
| BtoBプラットフォーム 契約書 | 3 |
| その他 | 6 |
| 導入済み（サービス名不明） | 5 |
| freeeサイン / MF / DocuSign / Adobe / paperlogic | 0（公開の自治体単位リストを今回の調査範囲では特定できず） |
| 導入検討・調達中 | 14 |

### 追加調査の方法（2026-12-14）

ベンダー公表資料で確認できなかった自治体について、公式サイトの入札・契約まわりのページを機械的に巡回し、「電子契約」に触れたページと添付資料を1件ずつ確認しました。あわせて、主な市や共同調達は個別に検索しています。次の場合は取りこぼしがありえます。

- 巡回した範囲（1サイト数十ページ）の外に掲載されている
- サイトが取得できない、または画面を JavaScript で組み立てている
- 公式サイトに何も掲載せずに使っている

### 主な出典

- クラウドサイン自治体向けページ・事例・プレス（例: [government](https://www.cloudsign.jp/government/)、[生駒市](https://www.cloudsign.jp/info/20220124_press/)、[さいたま市](https://www.cloudsign.jp/info/20261001_pressrelease/)）
- 弁護士ドットコム決算説明資料（導入自治体の一部抜粋）
- 自治体公式サイト（例: [札幌市](https://www.city.sapporo.jp/s026/237481.html)、[鹿屋市](https://www.city.kanoya.lg.jp/chijyouhou/digital/denshikeiyaku.html)、[神戸市](https://www.city.kobe.lg.jp/a32541/20220520_econtract.html) ※SMBCクラウドサインはクラウドサイン OEM として集計）
- GMOサイン／GMOグローバルサイン・HD プレス（例: [山梨県全市町村](https://www.gmogshd.com/news/news-17409)、[愛知11](https://www.gmogshd.com/news/news-14912)、[神奈川16](https://www.gmogshd.com/news/news-15311)、[北海道15](https://www.gmogshd.com/news/news-15423)、[静岡9](https://group.gmo/news/article/9816/)）
- 共同調達の資料（例: [岐阜県と県内市町村（総務省の事例集）](https://www.soumu.go.jp/main_content/001084130.pdf)、[盛岡広域8市町](https://www.city.morioka.iwate.jp/_res/projects/default_project/_page_/001/053/062/youryou02.pdf)）
- WAN-Sign／NXワンビシアーカイブズ（例: [鳥取県](https://www.wanbishi.co.jp/information/230725140000.html)、[芦屋市](https://www.city.ashiya.lg.jp/gyousei/gyoukaku/denshikeiyaku.html)、[北九州市](https://www.wanbishi.co.jp/information/231110140000.html)）

ベンダーが「一部抜粋」「他 N 自治体」とだけ書く場合、固有名詞が特定できない分は登録していません。

## 地図データ

- 出典: 国土交通省「国土数値情報（行政区域データ）」
- 加工・簡略化: [ricewin/simplify-japan-geojson](https://github.com/ricewin/simplify-japan-geojson)（TopoJSON）
- 配置: `web/public/geo/prefectures.topojson` と `web/public/geo/municipalities/XX.topojson`

利用時は国土数値情報のクレジット表記を維持してください。

## 免責

掲載データは公開情報の独自整理であり、各自治体の正式な契約状況・最新性を保証しません。商用判断や入札判断の根拠にしないでください。誤りを見つけた場合は `adoptions.csv` の修正 PR を歓迎します。

## スクリーンショット

![都道府県ビュー](docs/screenshots/e-contract-map-prefecture-view.png)

![市区町村ドリルダウン（愛知県）](docs/screenshots/e-contract-map-municipality-drilldown.png)
