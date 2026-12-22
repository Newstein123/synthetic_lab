import type en from "../en/overview";

const overview: typeof en = {
  title: "概要",
  description: "シンセティックな顧客でプロダクトの仮説を探り、実際の顧客で何を検証するかを決めましょう。",
  newProject: "新規リサーチプロジェクト",
  emptyTitle: "最初のリサーチプロジェクトを始めましょう",
  emptyDescription:
    "プロダクトとターゲット市場を説明してください。その後、シンセティックな顧客を生成してリサーチ実験を実行します。",
  createProject: "プロジェクトを作成",
  stats: {
    projects: "進行中のプロジェクト",
    personas: "シンセティックユーザー",
    experiments: "リサーチ実験",
    completedRuns: "完了したシミュレーション",
  },
  recentReports: "最近のリサーチレポート",
  allReports: "すべてのレポート",
  noReports: "シミュレーションが完了すると、ここにレポートが表示されます。",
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
