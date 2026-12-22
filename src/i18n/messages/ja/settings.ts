import type en from "../en/settings";

const settings: typeof en = {
  title: "設定",
  description: "アカウント、連携、上限、デモ。",
  integrations: "連携",
  integrationsDescription: "認証情報はサーバーの環境変数に保存され、ブラウザに送信されることはありません。",
  signedInAs: "ログイン中のアカウント",
  database: "データベース",
  databaseValue: "Supabase（Postgres、行レベルセキュリティ）",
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
  seconds: "{count}秒",
  demoData: "デモ",
  demoDataDescription:
    "InvoiceProデモは、プレゼンテーション用に事前に用意されたサンプル内容です。すべての画面でデモとして表示され、Geminiの出力として扱われることはありません。",
};
export default settings;
