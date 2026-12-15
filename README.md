# RE:ACT（リアクト）

> 気づきや知識を行動に変える、自分だけの第二の脳。

日常の経験・感情・思考・読書記録・リフレクションを記録し、そこから教訓を抽出・抽象化・関連づけ、
具体的な行動（チャレンジ）へとつなげる個人知識管理 Web アプリケーションです。

```
RECORD（記録）→ CONNECT（関連づけ・体系化）→ ACT（実践）→ REFLECT（振り返り）→ RECORD
```

全国情報教育コンテスト提出用プロトタイプです。

---

## 主な画面

| 画面 | 内容 |
| --- | --- |
| **Brain** | 衛星軌道型グラフ（中心＝テーマ、第1軌道＝共通教訓、第2軌道＝個別教訓、第3軌道＝記録）。ノーツ選択で詳細パネル（スマホはボトムシート） |
| **Knowledge** | 共通教訓・個別教訓・原記録の一覧。テーマ／タグ／文字列で絞り込み、編集、変更履歴、実践回数 |
| **Challenge** | Today's Challenges（チェックボックス）、提案の採用・編集・見送り、予定、実践履歴、振り返りメモ、直近7日間の実践表示 |

新規ノーツ・テーマ・設定・検索（⌘K / Ctrl+K）はすべてモーダルで完結します。

### 衛星軌道型グラフの読み方

- **色**：ノーツの種類（テーマ #8975AA / 共通教訓 #B19A68 / 個別教訓 #558D78 / 記録 #6584A8）
- **中心からの距離**：抽象度（内側ほど抽象的、外側ほど具体的）
- **大きさ**：関連する原記録の件数（重複は数えない・上限あり）
- **外枠**：緑の実線＝実践済み、破線＝実践予定
- **赤い破線**：明確に対立する教訓同士
- **点線**：関連（同じ種類のノーツ同士など）
- 凡例をグラフ左下に常時表示し、色だけに頼らずラベルでも確認できます

各共通教訓は「担当する扇形」を持ち、子の個別教訓・記録はその扇形の中に配置されるため、ノーツが重なりません。
複数の親を持つノーツは最初の親の扇形に置かれ、すべての親と線で結ばれます。
一つの共通教訓が複数テーマに属する場合も複製せず、同じノーツが各テーマの軌道に現れます。

---

## 使用技術

- Next.js 16（App Router）/ React 19 / TypeScript
- Tailwind CSS v4
- Cytoscape.js（座標指定 `preset` 相当の自前レイアウト）
- Lucide（アイコン）
- Zod（AI 応答のスキーマ検証）
- OpenAI API（Chat Completions の Structured Outputs ＋ Embeddings）※任意
- Supabase（PostgreSQL / Auth / RLS / pgvector / Storage）※スキーマのみ用意（Phase 4）
- Vercel（デプロイ先）

## ディレクトリ構成

```
src/
  app/
    page.tsx                 Brain
    knowledge/page.tsx       Knowledge
    challenge/page.tsx       Challenge
    api/analyze/route.ts     AI 分析（サーバー側のみで OpenAI と通信）
    api/status/route.ts      AI が設定済みかどうか（キーは返さない）
  components/
    AppShell.tsx             ヘッダー・タブ・モーダル・トースト
    brain/                   OrbitGraph（Cytoscape）, BrainView, NoteDetail
    knowledge/               KnowledgeView
    challenge/               ChallengeView, ChallengeCheck
    modals/                  NewNote / Theme / Settings / Search
  lib/
    types.ts                 データモデル
    orbit-layout.ts          衛星軌道レイアウトの座標計算
    selectors.ts             派生値（実践回数・関連記録数・Today's Challenge 等）
    store/mutations.ts       状態遷移（純粋関数）
    store/repository.ts      永続化境界（LocalRepository＝localStorage）
    store/store.tsx          React Context ストア
    analysis/schema.ts       AI 入出力スキーマ・サーバー側の検証
    analysis/demo-analyzer.ts デモ用の簡易分類（AIではない）
    server/openai.ts         OpenAI 呼び出し（サーバー専用）
    server/rate-limit.ts     簡易レート制限
supabase/schema.sql          テーブル・RLS・pgvector・Storage ポリシー
```

### 状態管理と AI 通信の流れ

1. 「保存」で **原記録をまず永続化**（分析の成否に関係なく失われない）
2. 分析モードに応じて
   - **AI**：関連候補の教訓を最大24件選び、`POST /api/analyze` に本文と候補だけを送信。サーバーは Embedding で候補を12件に絞り、Structured Outputs で JSON を取得 → Zod で検証 → **存在しない ID や不正な関係を除去**（クライアント側でも再検証）
   - **デモ**：ブラウザ内の簡易ルールで分類（結果は「簡易分類（デモ）」と表示され、AI の結果としては表示しません）
   - **手動**：分析しない
3. 結果（`link_existing / create_new / merge / contradict / unrelated / no_lesson`）を `applyAnalysis` が反映
   - 統合（merge）は新しい共通教訓を親として作り、統合前の教訓は削除せず `merged_into` で保持
   - 対立（contradict）は両方を保存し赤い破線で結ぶ
   - ユーザーが解除した関係は `status = removed` で残し、AI が再生成しない
4. チャレンジ候補は「提案」として翌日の予定で保存。採用・編集・見送りが可能

---

## ローカルでの起動方法（Mac）

Node.js 20 以上が必要です（推奨：22）。

```bash
cd re-act
```

```bash
npm install
```

```bash
npm run dev
```

ブラウザで http://localhost:3000 を開きます。環境変数なしでも **デモモード** で全画面を試せます。

本番ビルドの確認：

```bash
npm run build && npm start
```

## 環境変数の設定方法

`.env.example` を `.env.local` にコピーして値を入れます（`.env.local` は Git に含まれません）。

```bash
cp .env.example .env.local
```

| 変数 | 必須 | 説明 |
| --- | --- | --- |
| `OPENAI_API_KEY` | AI を使う場合 | サーバー側だけで読み込み、ブラウザには送信されません |
| `OPENAI_MODEL` | 任意 | 既定 `gpt-4o-mini`（Structured Outputs 対応モデルを指定） |
| `OPENAI_EMBEDDING_MODEL` | 任意 | 既定 `text-embedding-3-small` |
| `OPENAI_BASE_URL` | 任意 | 互換 API やテスト用モックを使う場合 |
| `AI_RATE_LIMIT_PER_MINUTE` | 任意 | 1 IP あたりの分析回数上限（既定 10 回/分） |

## AI API の設定方法

1. OpenAI のダッシュボードで API キーを発行し、`.env.local` の `OPENAI_API_KEY` に設定
2. `npm run dev` を再起動
3. アプリの **設定 → 分析モード → AI** を選び、送信されるデータの説明を確認して **同意** にチェック
4. ヘッダーのバッジが `AI` になれば有効です（同意がない場合は自動的にデモ分類になります）

外部 AI に送信されるのは「その記録の本文・タイトル・本人が書いた教訓・感情・タグ・テーマ名」と「関連候補として選んだ既存教訓の文面」だけです。
他の記録の本文、チャレンジ、振り返りは送信しません。サーバーログには本文を出力しません。
本文中の命令は「データ」として扱うようシステムプロンプトで指示し、ユーザー入力は JSON として区切って渡しています。

## Supabase の設定方法（Phase 4 で接続予定）

現時点のプロトタイプは **ブラウザの localStorage** に保存します。Supabase 接続の準備として以下を用意しています。

1. Supabase でプロジェクトを作成
2. SQL Editor で `supabase/schema.sql` を実行（全テーブルに RLS、`match_notes` 関数、非公開 Storage バケット `attachments` を作成）
3. Authentication でメールログイン等を有効化
4. `.env.local` に `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` を設定
5. `src/lib/store/repository.ts` の `Repository` インターフェースを実装した `SupabaseRepository` を追加（未実装）

## Vercel へのデプロイ方法

1. このリポジトリを GitHub に push
2. Vercel で「Add New Project」→ リポジトリを選択（フレームワークは自動で Next.js）
3. Environment Variables に `OPENAI_API_KEY` など必要な値を設定（設定しなければデモモードで動作）
4. Deploy

注意：現状のデータはブラウザごとに保存されます。また、レート制限はインスタンス内メモリのため、本格公開時は共有ストア（Supabase テーブルや Redis）に置き換えてください。
一般公開の前に、認証・アクセス権限・外部 AI 提供者のデータ取り扱い条件を必ず確認してください。

---

## デモモードと本番（AI）モードの違い

| | 手動 | デモ | AI |
| --- | --- | --- | --- |
| 教訓の抽出 | しない（自分で関連づけ） | 「大切」「気づいた」などを含む文を抜き出すだけ | LLM が抽出・抽象化 |
| 既存教訓との関連づけ | 手動 | 文字の類似度（bigram）で判定 | Embedding で候補を絞り LLM が判定 |
| 統合・対立の判定 | なし | なし | あり |
| チャレンジ候補 | 手動 | 定型文 | 記録に応じた具体的な行動 |
| 外部送信 | なし | なし | あり（同意が必要） |
| 表示 | 本人 | 「簡易分類（デモ）」バッジ | 「AI」バッジ |

データの保存先はどのモードでも現在は localStorage です。
サンプルデータ（架空）は `isSample` で区別され、設定から非表示・削除・復元できます。

---

## 実装状況

### 実装済み

- Phase 1：3 画面、共通デザイン、テーマ／ノーツの CRUD、サンプルデータ、localStorage 永続化、衛星軌道型グラフ（ズーム・パン・選択時の近傍強調・テーマ切替時の短いフェード）、詳細パネル／ボトムシート
- Phase 2：OpenAI 連携（Structured Outputs＋Zod 検証＋サーバー側 ID 検証）、Embedding による候補の再ランキング、教訓抽出・共通教訓生成・関連づけ・統合・対立、チャレンジ候補、分析中／失敗時の UI と再試行、レート制限、送信前の同意
- Phase 3：Today's Challenges（件数上限設定・優先順位）、チェックボックスでの実践記録（重複計上なし・解除で戻る）、振り返りメモ（記録ノーツとしてグラフに追加可能）、実践履歴、グラフ外枠への反映、もう一度実践（1週間後に再予定）
- その他：関連づけの追加・解除（解除した関係は AI が再生成しない）、教訓の編集と変更履歴、記録削除時の生成データの連動削除、検索、JSON エクスポート、レスポンシブ対応

### 未実装・今後

- Phase 4：Supabase 接続（Auth・RLS 付き DB への保存・pgvector 検索・Storage）※スキーマ SQL のみ作成済み
- Phase 5：Global View、Rediscovery、月表示カレンダー、ファイル添付、高度な統合ロジック
- 自動テスト（現在は Playwright による手動の動作確認のみ）

### 既知の制約

- データはブラウザごと（localStorage）。別端末とは同期されません
- デモ分類は抽象化ができないため、共通教訓が個別教訓と同じ文になります（候補として表示）
- レート制限はサーバーインスタンス内メモリ

---

## ライセンス

[MIT License](./LICENSE)

サンプルデータはすべて架空のものです。
