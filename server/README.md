# 解析サーバー（開発者向け）

全局解析・リアルタイム解析に加え、Issue [#92](https://github.com/phni3j9a/kifumate/issues/92) の Phase 2（日次枠＋月5枚チケット・精密/深読みの新規受付廃止）と、Phase 3 のリアルタイム解析PV1→PV3（[#94](https://github.com/phni3j9a/kifumate/issues/94)）を実装しています。アプリ画面・ストア説明・APIにはエンジン／評価関数の固有名を渡しません。この文書の固有名は、開発・ライセンス・入手手順のための記録です。

## 構成と仕様

- TypeScript Worker：匿名端末トークンを発行し、SHA-256から利用者別DOを特定。トークン原文・対局者名は保存しません。
- `Device`：SQLite-backed DO。`jobs`・`results`・`quota_usage`・`meta`を保存し、`alarm()`で複数局面を連続処理します。旧`usage`（週次集計）は移行前の記録として残し、新しい日次・チケット枠には適用しません。
- `Invitations`：環境ごとに一つのSQLite DO。招待コードのハッシュ・期限・取消・端末枠と、短期の入力試行数を一元管理します。
- モード別Container：本番・stagingとも `durable_object` policy。全局はジョブID、realtimeはセッションIDで専用の中継を起動します。別端末の棋譜・結果は混ぜません。局面ごとに開始局面と指し手列を再設定します。
- Python + cshogi中継：棋譜全体の合法手検証、USI、先手視点の評価値、1手・3手詰めの確認。詰み候補は全応手を再検証し、証明できた手順だけを返します。

| モード | 1局面の探索 | Threads | MultiPV | 本番・stagingのインスタンス |
| --- | --- | --- | --- | --- |
| `std`（全局解析） | 150ms | 1 | 1 | 1 vCPU、1536 MiB、2000 MB |

製品仕様（[kifumate-spec.md](../kifumate-spec.md)）のPhase 2として、新規の全局解析は `std` のみ受け付けます。`precise` と `/analyze/deep` の新規実行経路は削除し、旧版の完了済み `precise` / 深読み結果は閲覧用として保持します。リアルタイム解析は全局解析と独立した設定で、Phase 3として初回PV1（250ms）から継続PV3（500ms〜60秒、最大3候補）へ更新します。

入力上限は512手、JSONは16 KiB。開始局面（0手目）と全着手後を解析するため、結果は「手数+1」局面です。

### 日次枠・月5枚チケット

- 無料は **1日1局**（JST 0:00リセット）を優先消費し、その日の日次枠を使い切った後の2局目以降は **解析チケットを1局につき1枚**消費します。チケットは **月5枚**で、JST毎月1日0:00に5枚へリセットし、余りは翌月へ繰り越しません。
- 有料は **1日10局**（JST 0:00リセット）。有料中はチケットを消費しません。`ticketLimit` / `ticketRemaining` は有料中も未使用残を返し、無料へ戻ったときに未使用分をそのまま使えます。
- 有料→無料へ戻った場合も、当日の `daily` 使用実績を引き継ぎます。当日すでに1局以上解析していれば無料の日次残は0です。
- ジョブ受理時に **受理したJSTの日（`day`）・月（`month`）・消費元（`daily` または `ticket`）** を記録して予約します。予約は `queued` / `running` のジョブで、成功完了時だけ元の日・月へ使用数を確定します。失敗・中止・キャンセルは使用せず解放します。日・月をまたいで完了しても受理時の期間に属します。
- 同じ入力の重複リクエストは保存中の既存ジョブを返し、予約・消費を増やしません。完了済みの重複も再集計・追加消費しません。
- `GET /v1/quota` と各ジョブAPIの `quota` は次の形です（日時はUnixミリ秒）。

```json
{
  "paid": false,
  "dayStart": 1794754800000,
  "monthStart": 1793458800000,
  "dailyResetsAt": 1794841200000,
  "ticketResetsAt": 1796050800000,
  "dailyLimit": 1,
  "dailyRemaining": 1,
  "ticketLimit": 5,
  "ticketRemaining": 5,
  "completed": {"daily": 0, "ticket": 0},
  "reserved": {"daily": 0, "ticket": 0}
}
```

`dailyRemaining` / `ticketRemaining` は実行中・待ちの予約を除いた残数です。無料・有料とも日次・チケットの上限を超えた新規局は `429` `error: "daily_limit"` と最新 `quota` を返します（チケット切れも同じエラーです）。有料はチケットが残っていても日次上限で拒否します。

### 旧precise・深読みの互換と移行

- `POST /v1/jobs` は `mode` 省略または `"std"` のみ受け付けます。`mode: "precise"`（およびその他の値）は `400 invalid_mode` で明示的に拒否し、新しいジョブや予約を作りません。中継の `/analyze/deep` は `404` で、`precise` 用設定も削除済みです。全局解析は `150ms・1 vCPU・MultiPV 1` に統一します。
- 旧版で完了済みの `precise` ジョブと深読みデータは削除せず、`GET /v1/jobs/:id` で従来どおり全結果と `deep`（例: `{total, done}` と各局面の `deep`）を閲覧できます。旧250msの `std` ジョブは重複再利用せず、Phase 1以降の150ms `std` 完了ジョブ（フィンガープリントのバージョン2）は重複として再利用します。
- `Device` の初回起動時に旧スキーマから安全に移行します：`jobs` へ `day` / `month` / `source` 列、`quota_usage` テーブルを追加し、旧 `usage`・`jobs`・`results`・深読みデータは削除しません。旧 `usage` の週次回数は新しい日次・チケット枠へ引き継がず、移行後の新しい枠は未使用から開始します。
- 移行時点で旧形式の **進行中（`queued` / `running`）ジョブ** は新しい予約元を持たないため、`failed`・`error: "plan_changed"` として終了します。旧 `precise` の2段目も再開しません。利用者は新アプリから再依頼できます（失敗扱いなので新しい枠は消費しません）。
- `PreciseJob` のDurable Objectクラス・binding・Container設定は**破壊的削除を避けるため残します**（`wrangler.jsonc` の `deleted_classes` は追加しません）。新規ジョブは振り向けず、クラスも1 vCPUに揃えています。

### ジョブ・回数・保存期間

- 利用者ごとに実行は1局。追加依頼は順番待ちです。中止・待ちの取り消しは同じDELETE APIです。
- 同じ正規化済み開始局面文字列・USI指し手列・モードの重複は、保存中の既存ジョブを返します。開始局面の空白は正規化しますが、同じ盤面の異なるSFEN表現までは同一視しません。`mode` 省略と `"std"` は同じ `std` として扱います。`std` は150ms化に伴いフィンガープリントにバージョン2を含め、旧250msの `std` ジョブとは重複扱いしません。`precise` は新規受付しません。
- 無料は1日1局＋月5枚チケット、有料は1日10局。日次はJST 0時、チケットはJST毎月1日0時に区切ります。詳細・予約・確定・返却は前節のとおりです。
- 通信断でも `alarm()` で継続します。1回に1ジョブを最大16局面まで処理し、約4秒を過ぎたら次の局面を始めません。開始済みの探索は打ち切りません。権利確認と期限切れデータの削除はバッチの冒頭で1回ずつ行います。
- 各局面の送信前に60秒のwatchdogを設定し、コンテナ呼び出しは45秒で打ち切ります。送信直前と保存時に中止を確認し、結果と進捗（`cursor`）は局面ごとに同じSQLiteトランザクションで保存します。
- 完了・中止・局面エラーでバッチを終了します。使用数の加算はジョブ完了時だけ、完了確定と同じトランザクションで受理時の日・月へ行います。失敗・中止では加算しません。
- 一時障害は失敗した局面から再開し、局面ごとに最大5回試行します。不正な棋譜（422）は再試行せず失敗にします。
- 完了7日後にジョブ・結果・指し手列を削除します。失敗・中止も終了7日後に削除。**当月チケットの使用数は、完了ジョブを7日で消した後も月末まで残します**（日次使用数も当日分は残します）。旧週次 `usage` は移行前の記録として保持し、新しい回数には使いません。端末には結果を永続保存してください。
- 新方式は `ctx.container.start` で外向き通信なし・上表のサイズを指定し、8080番の `/health` 成功後に中継。全局はDOの無操作10秒で停止します。旧方式と異なり `max_instances` は設定できません。無料・有料とも全体の同時実行数の上限は設けません。端末ごとの回数・時間の上限とレート制限は維持し、有料の乱用は該当招待の取り消しで止めます。

### 受付停止と本番切り替え（#77）

- 乱用時は対象環境の `vars.PAUSE_FREE_ANALYSIS` に文字列 `"true"` を設定してデプロイ。無料の新規全局解析だけを503で拒否します。進行中の局・既存結果・有料機能は止まりません。解除は `"false"` に戻して再デプロイ。本番操作には承認が必要です。
- メンテナンス時は `vars.ANALYSIS_DRAIN="true"` を入口Workerに100%反映し、jobs・realtimeのPOST/PUTを遮断（GET・DELETEは通す）。本文受信期限30秒＋旧Device DO更新猶予300秒以上を待ち、待機中・実行中の局、realtime休止（hold最大5分）を考慮してdrainを確認します。無料だけを止める `PAUSE_FREE_ANALYSIS` は代用できません。今回の本番切替では承認された判定として360秒待ち、旧3アプリのactive=0を約60秒間に3回確認しました。
- **Phase 2（日次枠・チケット・precise/deep廃止）のデプロイ手順**：旧精密の応答を受け取れていない端末は、受付停止前に旧アプリで同期しておきます。その後、旧コードのまま `ANALYSIS_DRAIN="true"` を反映して新規全局・realtimeのPOST/PUTを止め、本文受信30秒と旧Device DOの更新猶予300秒以上を待ちます。`GET /v1/jobs` 等で待機中・実行中の全局ジョブが0になり、realtimeの休止（hold最大5分）も完了したことを確認してから、コンテナイメージとWorkerを同時に Phase 2 版へデプロイし、`ANALYSIS_DRAIN="false"` に戻します。drainをせずに切り替えた場合、旧形式で進行中だったジョブは上記のとおり `failed / plan_changed` になります。旧アプリは新しい `quota` 項目を読めないため、APIとアプリを同時に切り替え、stagingで新アプリの表示と既存データを事前確認してください。
- 本番は2026-11-22 JSTにv4へ一括切替済みです。今回はユーザー承認により月初を待たず、新しい端末別 `RealtimeAccount` の11月使用時間は0から開始しました。旧台帳は移行せず、#83で旧DOとともに削除しました。旧週次の全局回数・保存済み結果・招待は同じDOに残ります。新規の一般公開には引き続き #74 が必要です。[本番反映記録](docs/production.md)を参照。
- 新イメージは**次回起動時**に反映され、動作中の局を置換しません。緊急のイメージ更新も停止・drain後に実施。旧方式のクラス・application・イメージは削除済みで、旧方式へは切り戻せません。

## API

全応答はJSON、`Cache-Control: no-store`。端末発行以外は`Authorization: Bearer <token>`が必要です。HTTPSで呼び出してください。

| API | 内容 |
| --- | --- |
| `POST /v1/devices` | **空の本文**で発行。201 `{ "token": "64文字のランダムhex" }`。安全な端末ストレージに保存 |
| `GET /v1/entitlements` | 現在の権利。招待のAPI契約は次節 |
| `POST /v1/invitations/redeem` | 招待コードを端末へ登録。次節参照 |
| `GET /v1/quota` | `paid`, `dayStart`, `monthStart`, `dailyResetsAt`, `ticketResetsAt`, `dailyLimit`, `dailyRemaining`, `ticketLimit`, `ticketRemaining`, `completed: {daily,ticket}`, `reserved: {daily,ticket}` |
| `POST /v1/jobs` | ジョブ作成。新規202、重複200。下記本文のみ許可 |
| `GET /v1/jobs` | 保存中のジョブ一覧（結果本体なし）と`quota` |
| `GET /v1/jobs/:id?from=n` | `n`局面目以降の差分結果とジョブ状態・`quota`。旧完了`precise`は全件 |
| `DELETE /v1/jobs/:id` | 実行中／待ちを中止。終了済みには何もしない |

作成本文（`mode` は省略または `"std"` のみ）：

```json
{"initial":"startpos","moves":["7g7f","3c3d"],"mode":"std"}
```

`initial`は`startpos`または**`sfen `という接頭辞なし**のSFEN文字列。`moves`はUSI配列。対局者名等の追加キーは拒否します。形式は入口で検査し、駒配置や棋譜全体の合法性は中継で検査します。不正な棋譜はジョブの`failed / invalid_position_or_move`となり、回数には数えません。

ジョブ応答には`id`, `mode`, `status`, `next`, `total`, `createdAt`, `finishedAt`, `expiresAt`, `error`, `results`と`quota`があります。時刻はUnixミリ秒。状態は`queued / running / completed / cancelled / failed`です。`next`を次の`from`に渡してください。通信断後も最後に保存した`from`から再取得でき、結果の`ply`で重複を排除できます。

旧版の完了済み `precise` ジョブには `deep: {total, done}` が付き、**`completed` 応答は `from` に関係なく全局面**を深読み結果込みで返します。新規の `precise`・`/analyze/deep` は受け付けません。新規の `std` は完了時も差分結果を返します。

各結果：

```json
{
  "ply": 0,
  "score": {"kind":"cp","value":25},
  "candidates": [
    {"rank":1,"depth":10,"score":{"kind":"cp","value":25},"move":"7g7f","pv":["7g7f","3c3d"]}
  ],
  "mate": null
}
```

- 旧版の精密で深読みした局面には、保存済みの `deep: {ply, score, candidates, mate}`（5000msの結果）が付きます。外側は常に1段目の結果です。新規 `std` は MultiPV 1 の1候補のみ返します。
- `cp`は先手有利が正、後手有利が負。`bound`があれば`lowerbound / upperbound`も先手視点です。
- 詰みスコアは`kind: "mate"`、符号も先手視点、`winner: "sente" | "gote"`で勝つ側を示します。距離不明の`+ / -`は`value: null`。すでに詰んだ局面は距離0です。
- `score.kind === "mate"`は探索スコアであり、詰みの証明ではありません。画面で「詰みあり」と出せるのは`mate`があるときだけです。
- 証明結果は`mate: {plies: 1 | 3, pv: [...], branches: [{reply, mate}, ...]}`。`branches`は初手に対する全応手とその詰め手です。`null`は今回証明できていないという意味で、詰みなしの断定ではありません。王手されている局面はこの短手数検出の対象外です。
- 入玉宣言は**27点ルール（`EnteringKingRule=CSARule27`）**です。`bestmove win`は`score: {kind: "declaration", value: null, winner: "sente" | "gote"}`とし、候補は`declarationWin: true, pv: []`で`move`を持ちません。通常の着手や証明済みの詰みではないので`mate`はnullです。
- 候補がない終局では`candidates: []`。非詰みの終局で探索値がなければ`score: null`です。

主なエラー：400（入力・カーソル・`invalid_mode`）、401（端末未登録／認証）、403（リアルタイム解析に有料権利が必要）、404、413（本文過大）、415（JSON必須）、429（回数上限は`error: "daily_limit"`と`quota`付き、リアルタイムは`monthly_limit`、入口制限は`rate_limited`）。内部の例外やUSIの`id`・`info string`はAPIに返しません。

## 招待コード・権利（アプリ契約）

同じ端末トークンのまま、`POST /v1/invitations/redeem` に `Content-Type: application/json` と **`{"code":"ABCD-EFGH-JKMN-PQRS"}`**（Crockford Base32の16文字を4文字ずつ区切ったコード）を送ります（本文最大1 KiB・追加キー不可）。成功200：

```json
{"paid":true,"source":"invite","expiresAt":null}
```

`GET /v1/entitlements` も同じ形式です。期限付きコードの`expiresAt`はUnixミリ秒、無期限はnull。権利なしは`{"paid":false,"source":null,"expiresAt":null}`。stagingの開発許可リスト経由だけ`source:"development"`です。`GET /v1/quota`など既存の`paid`も連動します。アプリは入力成功後と起動・復帰時に権利を取得し、権利を永続的な購入済みフラグとして固定しないでください。入力コードを解析ログ・クラッシュログへ送らないでください。

| HTTP / error | 扱い |
| --- | --- |
| 400 `invalid_input` | 正規化後の形式・追加キー不正（Crockford Base32の16文字が必要） |
| 400 `invite_invalid` | 不存在・期限切れ・取消を統一。コードを再確認する |
| 409 `invite_full` | 他の端末で上限到達。発行者へ相談する |
| 401 `unauthorized` | 端末未登録／トークン不正 |
| 413 / 415 | 本文上限／JSON以外 |
| 429 `rate_limited` | 入口の公式レート制限。`Retry-After: 60`秒以上待つ |
| 429 `invite_rate_limited` | 全拠点共有の総当たり制限。`Retry-After: 900`秒以上待つ |
| 503 `rate_limit_unavailable` | 制限の設定漏れ。再試行を連打しない |

- コードは暗号学的乱数によるCrockford Base32の16文字（80ビット）、表示は`XXXX-XXXX-XXXX-XXXX`です。入力はNFKCで全角英数字を半角化し、大文字へ統一、ハイフン類・空白を除去して`O→0`・`I/L→1`を読み替えます。正規化後の16文字のSHA-256だけを保存し、原文は処理中だけ使って保存・ログ出力しません。旧64桁形式は受け付けません（端末トークン・管理鍵・取消用ハッシュの形式は変更なし）。
- 80ビットは約1.2×10²⁴通りで、既存の端末5回・IP20回／15分の厳密な試行制限と組み合わせれば、知人向けの招待配布で総当たりによる推測は現実的ではありません。
- 1コードにつき1〜100端末。期限・取消はコード全体に適用します。同じ端末の再入力は枠を消費しません。使用済み枠は取消・期限後も戻さず、端末交換時は別コードを発行します。複数コードを入力した端末はどれか一つが有効なら有料です。
- 全局解析は本文受信後、リアルタイム解析は本文受信後の開始確定前にもDOの最新権利を確認します。取消・期限は次のAPIで反映。稼働中のリアルタイム解析は次のリアルタイム解析API、通信がなければ休止期限（既定30秒、`hold: true`は5分）で停止します。受理済みの全局解析・保存済みの結果閲覧は取り消しません。
- 将来のRevenueCat連携は`Invitations.entitlement`に代わる照会を`Device.refreshEntitlement`とリアルタイム解析側の再確認へ接続し、同期の`paid()`を入口にします。回数集計・Pythonは独立です。招待権利は購入復元や端末バックアップとは別で、トークン再発行先へ自動移行しません。

### 管理スクリプト（コード原文を表示しない）

`server/`から実行します。管理APIは`INVITE_ADMIN_KEY`専用のBearer認証、端末トークンでは呼べません。発行はハッシュ・上限・期限だけのPOST、取消はハッシュのDELETEです。管理鍵ファイルは0600、コード出力先はgit管理外の`.local/`だけに制限します。**`set -x`・コードのコマンド引数・`cat`・git追加は禁止**。原文ファイルは安全な経路で対象者へ配布し、不要になれば削除してください。管理鍵は安全にバックアップしてください。

```sh
# staging初回だけ。secret listでINVITE_ADMIN_KEYが既存なら上書きせず既存の鍵ファイルを使う。
npx wrangler secret list --env staging
umask 077
mkdir -p .local
# 既存ファイルは上書きしない
(set -C; openssl rand -hex 32 > .local/invite-admin-staging.key)
npx wrangler secret put INVITE_ADMIN_KEY --env staging < .local/invite-admin-staging.key

node scripts/invitations.mjs issue --env staging --max-devices 3 \
  --expires-at 2027-01-01T00:00:00+09:00 --out .local/friends.txt
# 無期限なら --expires-at を省略。期限はISO 8601でタイムゾーンも明示する。
HASH=$(node -p "JSON.parse(require('fs').readFileSync('.local/friends.txt.json','utf8')).hash")
node scripts/invitations.mjs revoke --env staging --hash "$HASH"
# productionは --env production と --key-file "$HOME/.config/kifumate/invite-admin-production.key" を指定（後述）
```

コード原文は指定ファイル、ハッシュ・上限・期限は隣の`.json`へ0600・上書き不可で保存します。応答消失・途中失敗でも`.json`のハッシュで取消できます。管理鍵の保管先を変える場合は`--key-file <0600のファイル>`を指定してください。発行し直しても既存ハッシュの取消は復活しません。

## レート制限と費用の見張り

2026-11-17に[Cloudflare公式Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)を確認し、Wranglerの`ratelimits`を採用しました。環境ごとに別namespace IDです。いずれも拒否は429、本文の読み取りより前に制限します。

| 対象 | キー | 設定 |
| --- | --- | --- |
| 端末発行・管理API | IPのSHA-256＋用途 | 10回/60秒（用途ごと） |
| 全ての端末API（GET/DELETE含む） | 端末ハッシュ | 合計300回/60秒 |
| POST/PUT等 | 端末ハッシュ＋API種別 | 60回/60秒 |
| 招待入力 | 端末ハッシュ／IPのSHA-256（別々） | 各5回/60秒 |
| 招待入力の厳密な追加制限 | DO内で端末／IPごと | 5回／20回/15分 |

公式bindingは**拠点ごとの近似カウンター**で、同期前のバーストや複数拠点では設定値を超え得ます。請求の厳密な上限ではありません。招待の追加制限は単一DOのトランザクションで全拠点共有、形式不正や成功も数えます。窓は最初の試行から15分、古い試行行は次の試行時に削除。端末とIPはハッシュだけを保持します。IP共有のモバイル回線では他人の試行も含むので、正当な入力が拒否された場合も連打せず待ってください。端末の実在性検証は別課題です。

**今回作った見張り**：Workers Logsを全件有効化し、`api`（種別・method・status）、`api_rejected`（status・公開エラー）、`device_created`、`analysis_completed`（mode）、`container_failure`（固定の発生箇所・HTTPステータス・例外分類・起動からの経過msだけ。不明はnull。準備確認は最終失敗のみ。realtimeの古い要求と意図した停止による中断は記録しない）だけの構造化ログを残します。自動のinvocationログは無効にし、ヘッダー・本文・コード・キー・IP・トークン・人名を記録しません。完了イベントはクライアントが画面を離れていてもDOから出るため、利用回数の異常を追えます。

診断は`npx wrangler tail --env staging`（本番は`production`）で構造化consoleログを確認します。**tailの出力を共有・記録しないでください。** 自動メタデータにはリクエスト情報が含まれるため、報告には上記の固定診断フィールドだけを必要最小限で転記します。secretが表示された場合は閲覧だけでも漏えいとして扱い、原因の修正後に該当secretを差し替えます。設定一式をヘッダー・本文・ログへシリアライズしません。独自診断も例外のmessage・stack・任意のname、入力・キーを出しません。本文受信の30秒タイマーは受信完了時に解除します。

- 配布開始後は毎日、Cloudflare Dashboard → 対象Worker → Observabilityで`analysis_completed`の件数と429/5xx、端末発行数を前日と比較してください。最初の見直し目安は**全局解析200局/日、端末発行30台/日**。少人数向けの警戒値で、サーバーがこの値で自動停止するものではありません。
- 端末別上限（無料 全局1日1局＋月5枚チケット、有料 全局1日10局、リアルタイム解析 月300分）・無操作停止で増加を抑えます。費用の見積もりは[measurement.md](docs/measurement.md)（AIコーチ分を含む過去記録）を参照してください。
- 異常時は該当招待を取り消し、新規配布を止めます。全Workerを止める判断は影響を確認してMain／利用者が行います。
- 自動の課金通知・厳密な月額USD上限・全体の自動遮断は未実装です。通知のための外部サービス追加やアカウント全体設定変更はせず、まず構造化ログ＋既存の利用上限で運用します。

## リアルタイム解析（有料限定）

### API・アプリ側の接続方法

全局解析と同じ端末トークン・招待権利（stagingでは開発許可リストも）を使います。全局解析の回数とは独立しています。

| API | 内容 |
| --- | --- |
| `GET /v1/realtime` | 現在のセッション・最新結果・月の残りを取得。コンテナを起動せず、休止期限も延長しない |
| `POST /v1/realtime` | 最初の局面 `{initial,moves,hold?}` を送り開始。202 とサーバー生成の `sessionId` を返す |
| `PUT /v1/realtime/:sessionId` | `{initial,moves,sequence,hold?}` で局面を変更・休止から再開。202。`sequence` は1以上の単調増加整数 |
| `DELETE /v1/realtime/:sessionId` | オフ・解析対象を離れる・対局を閉じる・アプリのバックグラウンド移行で停止。停止完了後200。休止中でもオフになる |

POST/PUTとも`hold`は任意の真偽値です。分岐での自動解析は省略（または`false`）、本譜の「深く読む」は`true`を送ります。毎回のPOST/PUTに適用し、PUTで省略した場合は通常の期限に戻ります。`mode`・対局者名など他の追加キーは渡せません。開始局面とUSI配列・上限は全局解析と同じです。指し手列の**最後の局面だけ**を解析し、`result.ply`はその手数です。セッション中は端末側で`sequence`を増やし、返った`sessionId / sequence`が現在表示中の局面と一致するときだけ結果を表示してください。古い・重複のsequenceは409 `stale_sequence`、停止済み・古いsessionIdは409 `stale_session`です。

応答例（時刻はUnixミリ秒）：

```json
{
  "sessionId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "sequence": 2,
  "status": "ready",
  "searching": true,
  "result": {"ply":2,"depth":16,"score":{"kind":"cp","value":25},"candidates":[{"rank":1,"depth":16,"score":{"kind":"cp","value":25},"move":"2g2f","pv":["2g2f"]}],"mate":null},
  "error": null,
  "idleMs": 30000,
  "quota": {"monthStart":1793458800000,"resetsAt":1796050800000,"limitMs":18000000,"usedMs":12000,"remainingMs":17988000,"low":false}
}
```

`result`の実際の候補・評価・詰みの形式は全局解析と共通で、固有名を含みません。`result.depth`は候補1位の深さ（候補がなければ`null`）です。最初の準備中や新しい局面の初回結果が出るまでは`result: null`です。局面を探索中は`searching: true`で、最初の結果以降も`status: ready`のまま更新します。

| status | アプリ側の扱い |
| --- | --- |
| `preparing` | オン・準備中（初回／休止後） |
| `analyzing` | オン・解析中 |
| `ready` | オン・最新結果を表示 |
| `paused` | オンのまま休止。次のPUTで再開。結果は取得可能 |
| `off` | オフ。再び指すときPOSTで新規セッション |
| `limit` | 残り0分。`quota.resetsAt`を案内。翌月のPUTで再開可能 |
| `failed` | 失敗。理由は`error`。再試行は新規POST |

通信なしはサーバー状態ではなく、アプリが通信エラーから表示します。GETだけは無料端末も利用でき、`paid`を返します。作成／更新は403 `paid_required`、月の上限は429 `monthly_limit`（`quota.resetsAt`付き）です。DELETEは有料権利がなくても可能です。無料への変更を検知した端末の稼働は停止します。

アプリは202の後、前面で初回結果を待つ間は**250〜500ms間隔のGET**を行い、`ready`かつ`searching: true`の間は低頻度（例：1秒間隔）で更新を取得します。旧アプリは従来どおり`ready`でポーリングを止められます。次の操作では直ちにPUTし、前のHTTP応答を待たないでください。POSTの応答を失った場合はGETでsessionIdを回収します（再POSTは409 `session_exists`）。アプリを裏に回すときはGETを止めてDELETEを試み、通信断などで届かなければ自動休止に任せます。復帰時にGETし、pausedならsequenceを進めてPUT、off/failedならPOSTします。

**HTTPを採用した理由**：250msの初回探索と短いGETポーリングで連続操作に対応し、既存の認証・HTTP・Python中継を再利用できます。WebSocket接続を維持せず、通信断でも最後の局面操作から期限どおりに休止します。

### 探索・休止・時間の数え方

- **250ms → 500ms → 1秒 → 2秒 → 4秒 → …**と倍にして同じ局面を探索し、各回の結果で更新します。1回の探索は最大60秒で、上限に達したら60秒を繰り返します。終局（千日手を含む）・宣言勝ち・詰み評価の結果は繰り返さず、`searching: false`になります。コンテナの段階更新中に旧中継へ接続した場合も、従来どおり局面ごとに1回の結果を返します。同じエンジンプロセスとハッシュを再利用しますが、報告される深さが毎回増える保証はありません。
- 全局の `std` と独立に、初回（`round === 0`、250ms）は Threads 1・MultiPV 1、継続（`round > 0`、500ms〜60秒）は Threads 1・MultiPV 3 を設定します。`result.candidates` は順位順に最大3候補、`result.depth` は1位の深さです。中継は実際の`(Threads, MultiPV)`が変わるときだけエンジンを再設定します。候補は rank 1〜3 までを返し、初回は1候補、継続は最大3候補です。コンテナサイズは両環境とも`std`と同じです。
- 読み続けると待機中もCPUを使うため、稼働1分の実費は保守的な見積もりの**約$0.00143**（新サイズ。旧は約$0.00215）に近づきます。見積もりの内訳は[measurement.md](docs/measurement.md)を参照。
- 新方式ではセッションごとの `RealtimeEngine` が探索し、別端末との固定枠衝突はありません。端末ごとの `RealtimeAccount` が休止・明示停止・月間利用時間を管理し、エンジンを破棄しても月枠は継続します。
- 局面更新は旧HTTP要求を破棄し、中継は新しい要求を**USIロック取得前**に登録して旧探索に`stop`を送ります。旧bestmoveを読み切ってから新局面へ移り、中継では`sessionId / sequence / round`で順序を判定し、遅れた古い要求で新しい探索を止めません。遅延結果も破棄します。初回の共通起動は局面変更ではやり直しません。
- `REALTIME_IDLE_MS`の既定は`30000`、`hold: true`用の`REALTIME_HOLD_IDLE_MS`の既定は`300000`（どちらも許容1000〜300000ms、不正値は既定へ）。応答の`idleMs`にはそのセッションに適用した設定値を返し、期限は**最後に受理したPOST/PUT**から測ります。再探索・探索完了・ポーリングは期限を延長しません。永続alarmで休止・上限停止を行い、明示停止はコンテナをdestroyします。停止失敗時は枠と集計を保持し1秒後に再試行します。新方式では停止済みの起動世代への遅着要求はコンテナを起動せず拒否します。予期しない終了もエンジンのmonitorで検知し、台帳へ通知。GET中の経過時間は暫定値で、終了通知が遅れても停止観測時刻までで確定します。
- 数えるのは**コンテナ起動要求から停止完了までの壁時計時間**。準備・探索・結果が出た後の待機・停止処理を含み、局面数やCPU使用時間では数えません。初回要求／手動起動から料金が始まる[公式の説明](https://developers.cloudflare.com/containers/platform/pricing/)に合わせたサーバー時計による集計で、Cloudflare請求メーターとの完全一致を保証するものではありません。
- 月300分（18,000,000ms）、**JST月初0時**で区切ります。月をまたぐ稼働は両月へ分割。残り時間までのalarmを設定し、使い切ると停止します。利用上限値で集計を丸めるため、alarmの遅延や停止処理の端数を超過請求しません。翌月に勝手に再起動はせず、次の局面更新で再開します。
- `quota.low`がtrue（残り10%未満）のときだけ残りを知らせ、それ以外では上限・残りを画面に出さないでください。停止・失敗したセッションも実際の稼働時間は返却しません。全局解析の失敗時の回数返却とは別です。
- 利用量と最新セッションはリアルタイム解析用Container DOのSQLiteへ永続化し、DOの再生成でも集計を継続。DO障害で探索状態を失った場合は次のPUTで探索を再開します。停止済みの結果は最終操作から7日後のアクセス時に削除し、月利用量は当月・前月を保持します。月上限になったセッションID・sequenceだけは翌月の再開用に最大40日保持します。次のセッションで上書きされるため、必要な解析結果は端末に保存してください。
- 内部の権利・端末ヘッダーはDeviceが必ず上書きします。本文待機中の別要求での権利更新に加え、開始確定前にも招待DOを再照会します。休止のためにコンテナの停止完了を待った場合は、再開直前に改めて照会します。POST/PUTの再照会で失効が分かった場合も、所有中の稼働を停止してから403を返します。稼働中の取消の能動通知は未実装（次のリアルタイム解析APIか無操作休止で停止）です。

## ローカル開発

npm・解析コンテナのPython依存の監査結果は[依存ライブラリの脆弱性精査](docs/dependency-audit.md)を参照してください。

必要：Node.js 22以降、Python 3.12、Docker（linux/amd64）。ホストへのsudo操作は不要です。Dockerfileのapt操作はビルドコンテナ内だけです。

```sh
cd server
npm ci
python3 -m venv container/.venv
container/.venv/bin/pip install -r container/requirements.txt pytest==9.0.2
npm test                  # Workersランタイム・SQLite DO・公式レート制限、偽の中継
npm run test:python       # 偽USIプロセス・合法手・評価正規化・詰み
npm run typecheck
node scripts/test_invitations.mjs
npm audit
```

### 評価関数の配置（コミット禁止）

水匠11 Plusの評価関数は利用者が正規の入手権限を用意してください。[公式案内](https://yaneuraou.yaneu.com/2026/10/14/tsuyou-11-mini-micro-released-under-mit-license/)から頒布元を確認できます。**このリポジトリ・公開イメージで再配布しません。** 今回の取得元はユーザー指定のローカル保管物です：

```sh
mkdir -p container/eval
cp /home/server/projects/sekirei-weight/data/raw/teacher/suisho11plus/ee23379ab3bb0422e7d2f3f8df4feb297a77e6cbada6a350926fd4757bea9478/eval/nn.bin container/eval/nn.bin
```

- SHA-256：`a78b7f889843037d344f482623b3febd124ead5c1f34f134d9f1c2c78cd0f829`
- アーキテクチャ：`SFNN_halfka2_1024_7_64_k3k3`、USIオプション`FV_SCALE = 40`。
- `container/eval/`全体をgitignoreしています。Dockerビルド内でもSHA-256が一致しなければ失敗します。エンジンのバイナリもGitへ追加しないでください。

### エンジン・CPU・ライセンス

Dockerfileは[やねうら王公式ソースのV9.70コミット](https://github.com/yaneurao/YaneuraOu/commit/76d58ef2e4cf64116784f41fd4816425ab6817ee)を固定し、公式の生成スクリプトで該当ヘッダーを作り、`YANEURAOU_ENGINE_SFNN_halfka2_1024_7_64_k3k3`でビルドします。

[Cloudflare公式の対応イメージ](https://developers.cloudflare.com/containers/get-started/#the-container-image)は`linux/amd64`です。将来の配置先までAVX2/BMI2を保証する資料はないため、**互換版とAVX2版を同梱し、起動時に実機の命令セットを確認**します。

- 互換版：`TARGET_CPU=OTHER`（`NO_SSE`スカラー実装）、`-march=x86-64 -mtune=generic`。公式Makefileの`NO_SSE`ターゲットは32bit用なので使いません。
- 高速版：同じコミット・アーキテクチャの`TARGET_CPU=AVX2`。公式Makefileの`corei7-avx`とBMI1/BMI2の前提に合わせ、`avx avx2 xsave bmi1 bmi2 popcnt ssse3 sse4_1 sse4_2 aes pclmulqdq cx16`をすべて必要とします。
- `/proc/cpuinfo`の**全vCPUの共通flags**が揃う場合のみAVX2版を使います。取得失敗・欠落・1 CPUでも非対応なら互換版へ戻します。CPUモデル名だけでは判断しません。
- 両版は同じ評価関数・`FV_SCALE=40`・探索設定を使用します。時間制限は変えず、AVX2で同時間内の探索量を増やします。実機のモデル／flagsと局面数・深さの比較は[measurement.md](docs/measurement.md)に記録しています。

中継はGPL-3.0-only、cshogiおよびエンジンはGPL-3.0系です。`container/LICENSE`が本文です。Worker部分と評価関数の利用条件とは別です。イメージを第三者へ配布する場合はソース提供を含むGPLおよび評価関数の条件を別途確認してください。既存の別アプリのコードは参照・コピーしていません。

### 実エンジンスモークとWorker起動

```sh
docker build --platform linux/amd64 -t kifumate-analysis:local container
docker run -d --rm --name kifumate-smoke --cpus=2 --memory=2g \
  -p 127.0.0.1:18080:8080 kifumate-analysis:local
curl -fsS --retry 5 --retry-all-errors --retry-delay 1 http://127.0.0.1:18080/health
python3 scripts/measure.py --direct --url http://127.0.0.1:18080 --plies 6
docker stop -t 3 kifumate-smoke
npm run dev
```

中継は外部に直接公開しません。ローカルのポートも上記のようにloopbackへ限定してください。テストの`measure.py`は`mock/data/sample-game.json`から指し手だけを抽出します。

CPU確認・探索量比較には、HTTP非公開の`container/benchmark.py`を同じイメージ内で実行します。`--cpu-only`でモデル・flags・自動選択結果、`--sfen '<局面>' --modes std`で互換版/AVX2版の3反復中央値を出力します。各探索は新規プロセス・空ハッシュで、バイナリの順序を反復ごとに入れ替えます。ローカルは`docker run --rm --cpus=1 ... python /app/benchmark.py ...`で実行します。stagingでは公式のContainer実行APIを使用してください。

過去のWrangler SSHは稼働中でもWebSocket 400となったため、一時的なsecret保護・staging限定入口から固定ベンチだけを実行しました。終了後に入口・RPC・secretを削除し、停止猶予を10秒へ戻しています。診断用HTTP APIは残していません。

## stagingデプロイ・検証

対象は`kifumate-analysis-staging`のみ。既存の別アプリやWorkersプランを変更しません。他の担当が使う`DEV_PAID_HASHES`など、**値を読み出せない既存secretは上書き・削除しない**でください。

```sh
cd server
npx wrangler whoami
# 認証がなければ停止。対話ログインは自動実行しない。
npx wrangler deployments list --env staging
# main以外の作業版が載っていたら、上書きせず担当者へ確認する。
npx wrangler secret list --env staging
npm run deploy
# 初回だけ前述の手順でINVITE_ADMIN_KEYを追加。既存なら追加しない。
node scripts/smoke_invitations.mjs
```

スモークはstagingだけに招待を一つ発行し、成功・端末枠・取消反映、公式の招待入力／端末API／発行制限、65秒後も残るDOの15分制限を確認します。**finallyで確認コードを取り消し、コンテナは起動しません**。原文と取消用メタデータは`.local/`へ0600保存。IPの15分窓を消費するため連続再実行せず、15分以上空けてください。公式bindingは近似なので瞬間並列バーストだけで判定せず、端末APIを短い間隔で直列に呼びます。

開発有料権利は`ENVIRONMENT=local/staging`かつ`ALLOW_DEV_PAID=true`のときだけ、secret `DEV_PAID_HASHES`（端末トークンのSHA-256、カンマ区切り）で許可します。Workerがenvで判定し、許可／不許可の真偽値だけを内部ヘッダーへ渡します。productionではフラグやsecretを誤って設定してもこの代替手段は無効です。通常の計測も招待を使えば共有secretを変更せずに行えます。

リアルタイム解析の計測は、招待権利を付けた計測専用端末のトークンを使います（既存secretは変更しない）。通常30秒の休止、`hold`で35秒の時点でも探索が継続すること、初回応答・同一局面の深さの変化・停止と利用量を確認します。`--hold-seconds`で継続確認時間を変更できます。

```sh
python3 scripts/measure_realtime.py \
  --url https://kifumate-analysis-staging.yuki-nakano-1020.workers.dev \
  --token-file .local/realtime-device.json
```

全局解析のスモークは、新規の招待済み端末で `python3 scripts/measure.py --url <staging URL> --token-file <端末ファイル>` を実行して確認します（`std` のみ、150ms・1 vCPU・MultiPV 1）。終わったら計測用の招待を取り消してください。

計測後は全3個のContainer applicationで次を確認します（対象IDは`npx wrangler containers list --env staging`で確認）。`healthy / starting`は準備済み容量で、利用者の実行中とは区別してください。

```sh
for ID in $(npx wrangler containers list --env staging --json | jq -r '.[] | select(.name | startswith("kifumate-analysis-staging-")) | .id'); do
  npx wrangler containers instances "$ID" --env staging --json  # 使用slotはinactive
  npx wrangler containers info "$ID" --env staging             # active=0 / assigned=0
 done
```

最新の確認結果は[production.md](docs/production.md)、解析の実測は[measurement.md](docs/measurement.md)を参照してください（いずれもAIコーチ削除前の記録を含む履歴です）。

## productionの準備とデプロイ

本番への反映はユーザー承認後に行います。登録済み環境の更新は「通常の更新・再デプロイ」を使い、初回登録を繰り返さないでください。

- Worker名：`kifumate-analysis-production`。DO namespace・レート制限・Containerはstagingとは別。
- 本番URL：**`https://kifumate-api.quarterlambda.com`**。同じアカウントのactiveなzone `quarterlambda.com` を確認済みです。第1階層のサブドメインで、[Workers Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)としてWranglerがDNSと証明書を構成します。workers.dev・preview URLは無効。既存DNSとの競合は勝手に置換せず停止して確認します。
- ネイティブアプリ専用。CORSヘッダーを付けず、productionで`Origin`付き要求とOPTIONSは403 `browser_forbidden`。これは端末認証の代わりではなく、HTTPクライアントによる偽装を防ぐものではありません。
- 本番は2026-11-22 JSTから解析単位の新方式。旧3 applicationは削除済みです。
- varsは解析・リアルタイムの設定のみです。`ALLOW_DEV_PAID`・`DEV_PAID_HASHES`による有料化は本番で無効（テストあり）。

必要な**本番専用secret**：

| 名前 | 用途 |
| --- | --- |
| `INVITE_ADMIN_KEY` | 招待発行・取消用。staging管理鍵とは別の新規乱数 |

### デプロイ前のDNS確認（初回・通常更新共通）

DNS読み取り権限のある経路（Cloudflare Dashboard → `quarterlambda.com` → DNS → Records、DNS readを持つAPIトークン、またはMCP）でDNS一覧を開き、`kifumate-api.quarterlambda.com`を検索します。別用途のA・AAAA・CNAME等がないことを確認し、Workers & Pages → `kifumate-analysis-production` → Settings → Domains & Routesでも、このホストが同WorkerのCustom Domainであることを確認してください。初回は未登録、通常更新では既存の本番Workerへの関連付けだけを許可します。競合・別Workerへの関連付け・確認できない状態ならデプロイせず停止します。Wranglerの現在のOAuth権限ではDNS一覧APIは403になるため、これだけで確認済みとは扱いません。既存の同WorkerへのCustom Domainの紐付けとWranglerの変更内容（`domains/changeset`の競合・追加・削除）も補助として照合しますが、DNS一覧の確認の代わりにはしません。確認のために認証権限を勝手に変更しないでください。

**非TTY（エージェント・CI・出力のリダイレクトを含む）では、Wrangler 4.164.0はCustom Domainの`override_existing_origin`と`override_existing_dns_record`を自動的に有効にし、既存DNSの置換を確認しません。** 対話確認に頼らず、必ず上記の一覧を事前確認してください。これは追加オプションを指定しなくても起きる挙動です（[公式Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)、インストール済みWranglerの`publishCustomDomains`実装で確認）。

### 初回登録の前提確認

以下は`server/`から実行します。上記DNS確認を済ませ、初回の一時secretファイルはまだ作りません。

```sh
npm ci
python3 -m venv container/.venv
container/.venv/bin/pip install -r container/requirements.txt pytest==9.0.2
npm test && npm run typecheck && npm run test:python
node scripts/test_invitations.mjs
npx wrangler whoami
# 本番の既存secretがあれば、読めない値を上書きせずここで停止・確認する。
npx wrangler secret list --env production
# 初回でWorker未作成のエラーなら想定内。認証／権限エラーの場合は停止する。
# ローカルだけの検査（Dockerビルドあり、リモートへのアップロードなし）
npx wrangler deploy --env production --dry-run
```

### 初回登録・実デプロイ（承認後、一度だけ）

**以下のブロック全体をまとめて実行**します。デプロイ直前にリポジトリ外の`~/.config/kifumate/production-deploy.XXXXXX/secrets.json`を0600で作り、登録後は削除します。trapにより途中失敗でも一時ファイルを残しません。この初回登録用のファイルには、初回に設定する管理鍵を含めます。

```sh
(
  set -eu
  set +x
  umask 077
  CONFIG_DIR="$HOME/.config/kifumate"
  mkdir -p "$CONFIG_DIR"
  DEPLOY_DIR=$(mktemp -d "$CONFIG_DIR/production-deploy.XXXXXX")
  trap 'rm -f "$DEPLOY_DIR/secrets.json"; rmdir "$DEPLOY_DIR"' EXIT
  export KIFUMATE_DEPLOY_DIR="$DEPLOY_DIR"
  node --input-type=module <<'JS'
import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
const secrets = {
  INVITE_ADMIN_KEY: randomBytes(32).toString('hex'),
};
writeFileSync(join(process.env.KIFUMATE_DEPLOY_DIR, 'secrets.json'), JSON.stringify(secrets), {mode:0o600, flag:'wx'});
// 管理APIのBearer認証に必要なため、この鍵だけはローカルに保持する。
writeFileSync(join(homedir(), '.config/kifumate/invite-admin-production.key'), secrets.INVITE_ADMIN_KEY+'\n', {mode:0o600, flag:'wx'});
JS
  npx wrangler deploy --env production --secrets-file "$DEPLOY_DIR/secrets.json"
  npx wrangler secret list --env production
)
```

- **管理鍵だけは保持が必要**です。Cloudflareから値を読み出せず、後の招待発行・取消で使うため、`~/.config/kifumate/invite-admin-production.key`（0600）へ保存します。管理スクリプトには`--key-file "$HOME/.config/kifumate/invite-admin-production.key"`を渡します。
- 失敗した場合も一時ファイルは削除されます。Cloudflareへ登録済みの可能性があるので**初回ブロックを無条件に再実行しない**でください。既存secretとデプロイ状態を確認し、登録済みなら次節の通常デプロイで再開します。残った管理鍵ファイルも勝手に上書き・削除しません。
- 旧手順で`.local/production-secrets.json`などのコピーを作っていた場合は再利用せず削除し、キーの原本とCloudflareの登録値を正とします。

### 通常の更新・再デプロイ

**Phase 2のAPI・アプリは同時に切り替えてください。** 旧アプリは新しい `quota`（日次・チケット）項目を読めず、旧版の `precise` / 深読み・勝負所やり直し導線も新サーバーでは動きません。旧版向けに旧 `quota` 形式を返す互換処理は行いません。[配布APK](../app/README.md#androidの配布apkビルド)で上書き更新を案内してください（アンインストール不要）。stagingで新アプリの表示と既存データ（保存済みの旧 `precise` / 深読み結果を含む）を事前に確認してください。

旧版のAIコーチAPIは廃止し、精密解析・勝負所の自動深読みの新規受付も廃止しました。更新後に各 `Device` が初期化されると、旧コーチ専用のテーブルを削除し、旧スキーマへ必要な列・テーブルを追加します。旧 `usage`・旧完了ジョブ・結果・深読みデータは保持し、旧形式の進行中ジョブは `failed / plan_changed` で閉じます。利用者にはアプリの上書き更新を案内してください。

Phase 2の更新ではコンテナイメージとWorkerの両方を同時に更新し、前述のdrain手順（`ANALYSIS_DRAIN="true"`で新規受付を止め、待機中・実行中の全局ジョブとrealtimeの休止が終わってから切替）に従ってください。保存済みの旧250ms `std` ジョブは重複再利用せず、150ms `std` の完了ジョブは再利用します。

通常更新はテスト・型検査と「デプロイ前のDNS確認」の後に `npx wrangler deploy --env production`。管理鍵は再生成せず、キーを変えない更新では `--secrets-file` は付けません。

Phase 2のスキーマ移行後にDOだけを旧版へ戻す手順はサポートしません。旧Workerは日次・チケットを解釈せず、削除した深読み経路も再開できません。非常時もdrainと整合確認なしに切り戻さないでください。

### envとsecret更新の反映・漏えい時の差し替え

[公式Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)によると、`wrangler secret put/delete`はWorkerの新しい版を作成して即デプロイします。[公式DOコード更新](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/)では、停止中のDOは次回起動時に最新版を使い、実行中のDOは既定で最大300秒まで旧版を継続してからリセットされます。更新直後に全DOが即切替とは扱わず、secret更新後は5分の猶予を置き、対象の管理APIで確認してください。旧版が切り替わるまで旧鍵が有効な場合もあります。

[公式Bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/#making-changes-to-bindings)は、bindingだけの更新でWorker isolateが再利用され、グローバルに保存した派生値が古いままになる点も注意しています。この実装では設定の派生コピーを作らず、DOへ与えられるenvを直接参照します。envを同期するためにsecretを内部HTTPヘッダー・本文・ログへ載せる必要はありません。中断を伴う緊急の即時更新が必要な場合だけ、影響を確認して公式の`--durable-objects-code-update-mode immediate`を検討します（通常更新には追加しません）。

内部ヘッダーは認証情報ではありません。Worker→Deviceは`Content-Type`だけを外部から許可し、`Authorization`や外部指定の内部ヘッダーは転送しません。`X-Dev-Paid`はサーバー判定の真偽値、`X-Invite-IP`はCloudflareが付与する[`CF-Connecting-IP`](https://developers.cloudflare.com/fundamentals/reference/http-headers/#cf-connecting-ip)のSHA-256です（認証には使わず、招待試行制限用）。Device→Realtimeは`X-Realtime-Owner`を自身のDO ID、`X-Device-Hash`を登録済み端末ハッシュ、`X-Dev-Paid`／`X-Dev-Entitlement`を自身の権利判定で必ず上書きします。DOは公開HTTPエンドポイントではなくbinding経由だけで呼びます。これらは鍵・トークン原文ではなく、値だけでAPI認証や有料化はできません。ただし識別用の仮名値であるため、tailの共有・記録禁止は同じです。

秘密情報が表示された場合は、原因修正のデプロイ後、影響を受けた環境の該当するsecretだけを差し替えます。新しい値は標準入力で渡し、ファイル・引数・ログへ残しません。

### デプロイ後の確認

```sh
npx wrangler secret list --env production
curl --fail --silent --show-error -X POST https://kifumate-api.quarterlambda.com/v1/devices -o /dev/null
# ブラウザ経由が403、Access-Control-Allow-Originがないこと
curl --silent --show-error -i -X OPTIONS https://kifumate-api.quarterlambda.com/v1/devices \
  -H 'Origin: https://example.com'
```

初回は少数の期限付き招待から配布し、`GET /v1/entitlements`・ログ・Cloudflareの使用量を確認してください。確認用コードは取消し、Containerがinactive・active=0/assigned=0になったことを確認してから終了します。実施済みのデプロイ結果は[production.md](docs/production.md)を参照してください（AIコーチ削除前の履歴を含みます）。

## 一般公開前に必要なこと

- `shortcut:` App Attest / Play Integrityは未実装。匿名トークンの再発行・IP変更による無料枠の回避を完全には防げません。今回は知人向けの少人数配布で、一般公開の安全性を保証しません。
- ストア購入権利検証と端末移行・購入復元の設計。招待はRevenueCatの購入状態とは別です。
- 新方式の大規模負荷試験は未実施。
- アプリ本体、RevenueCat連携、能動的な失効通知、全体予算の自動停止、請求メーターとの突合は範囲外です。
