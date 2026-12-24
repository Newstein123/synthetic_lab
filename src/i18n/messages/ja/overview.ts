import type en from "../en/overview";

const overview: typeof en = {
  title: "概要",
  description: "AI テスターがサイトを試す様子を見て、つまずく箇所を直しましょう。",
  newProject: "新規プロジェクト",
  emptyTitle: "最初のサイトをテストしましょう",
  emptyDescription:
    "サイトを登録し、顧客像を説明してください。それをもとにした AI テスターが実際のタスクを試し、つまずいた箇所を報告します。",
  createProject: "プロジェクトを作成",
  stats: {
    projects: "進行中のプロジェクト",
    personas: "シンセティックユーザー",
    experiments: "ユーザビリティテスト",
    completedRuns: "完了したテスト実行",
  },
  recentReports: "最近のレポート",
  allReports: "すべてのレポート",
  noReports: "テスト実行が完了すると、ここにレポートが表示されます。",
  recentActivity: "最近のアクティビティ",
  demo: "デモ",
  activity: {
    projectCreated: "プロジェクトを作成",
    personaGenerated: "シンセティックユーザーを生成・編集",
    personaSaved: "シンセティックユーザーを保存",
    experimentCreated: "実験を作成",
    reportGenerated: "レポートを生成",
    simulation: "シミュレーション：{status}",
    decision: "意思決定：{status}",
    run: "{experiment} · 実行 #{number}",
  },
};
export default overview;
