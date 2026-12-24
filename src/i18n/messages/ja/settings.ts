import type en from "../en/settings";

const settings: typeof en = {
  title: "設定",
  description: "アカウント、連携、上限、デモ。",
  integrations: "連携",
  integrationsDescription: "認証情報はサーバーの環境変数に保存され、ブラウザに送信されることはありません。",
  signedInAs: "ログイン中のアカウント",
  database: "データベース",
  databaseValue: "Supabase（Postgres、行レベルセキュリティ）",
  worker: "ブラウザワーカー（ユーザビリティテスト）",
  workerOnline: "オンライン",
  workerOffline: "オフライン · 最終確認 {when}",
  workerNever: "まだ確認されていません",
  aiProvider: "AIプロバイダー",
  mockProvider: "モックプロバイダー（テスト専用）",
  notConfigured: "未設定",
  geminiHint: {
    before: "サーバーの環境変数に",
    after: "を追加して再起動すると、ペルソナ生成、シミュレーション、分析、レポートが有効になります。",
  },
  limits: "上限",
  limitsDescription: "コストと実行時間を予測しやすくするため、すべての実験に適用されます。",
  limit: {
    participants: "実験あたりの参加者数",
    questions: "実験あたりの質問数",
    concurrentRuns: "ユーザーあたりの同時実行数",
    personasPerGeneration: "1回の生成あたりのペルソナ数",
    attempts: "シミュレーション回答あたりの試行回数",
    timeout: "モデル呼び出しのタイムアウト",
  },
  usage: {
    title: "今月の利用状況",
    description: "リサーチのために行ったAIモデルの呼び出しと、ブラウザでのタスク試行です。上限は毎月1日（UTC）にリセットされます。",
    cost: "推定AI費用",
    attempts: "ブラウザでのタスク試行",
    ofLimit: "{limit}中{used}",
    resets: "上限に達すると、1日まで新しい実行を開始できません。",
    calls: "AIモデルの呼び出し",
    inputTokens: "入力トークン",
    outputTokens: "出力トークン",
    priceNote: "費用は、入力100万トークンあたり{input}、出力100万トークンあたり{output}で計算した推定値です。",
  },
  seconds: "{count}秒",
  demoData: "デモ",
  demoDataDescription:
    "デモとして表示される2つのプロジェクトです。Sauce Labsの練習用ショップで実際に行ったユーザビリティテストの記録のコピーと、事前に用意したInvoiceProのインタビュー調査です。どちらもあなたのアカウントでは実行されていません。",
};
export default settings;
