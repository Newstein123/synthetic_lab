import type en from "../en/domain";

const domain: typeof en = {
  productStage: { idea: "アイデア", prototype: "プロトタイプ", mvp: "MVP", launched: "ローンチ済み", scaling: "拡大期" },
  decisionStatus: { not_started: "未着手", in_progress: "進行中", completed: "完了" },
  priority: { high: "高", medium: "中", low: "低" },
  level: { low: "低", medium: "中", high: "高" },
  experienceLevel: { novice: "初心者", intermediate: "中級者", expert: "上級者" },
  experimentType: {
    problem_discovery: {
      label: "課題の発見",
      description: "解決策を示す前に、顧客がいまその課題をどう経験しているかを探ります。",
    },
    concept_evaluation: {
      label: "プロダクトコンセプト評価",
      description: "コンセプトへの反応を確認します。わかりやすさ、自分ごと感、採用する理由・しない理由。",
    },
    feature_preference: {
      label: "機能の優先度調査",
      description: "どの機能が最も重要で、どれがあれば嬉しい程度で、どれが不要かを把握します。",
    },
    pricing_exploration: {
      label: "価格の探索",
      description: "価格の受け止め方やプランの好みを探ります。シミュレーションの回答は支払意思額ではありません。",
    },
    messaging_positioning: {
      label: "メッセージ・ポジショニング評価",
      description: "見出し、価値提案、ポジショニングが顧客ごとにどう受け止められるかを検証します。",
    },
    usability_test: {
      label: "ユーザビリティテスト（実サイト）",
      description:
        "シンセティック参加者が、許可されたあなたの実際のウェブサイトを隔離されたブラウザで操作し、タスクに挑戦します。すべての発見は記録された操作とスクリーンショットに紐づきます。",
    },
  },
  findingType: {
    theme: "共通テーマ",
    need: "顧客ニーズ",
    pain_point: "ペインポイント",
    preference: "機能の好み",
    pricing: "価格への懸念",
    objection: "反対意見",
    opportunity: "機会",
    contradiction: "矛盾",
    gap: "未解決の問い",
    data_quality: "データ品質",
  },
  researchLanguage: { en: "英語", ja: "日本語" },
};
export default domain;
