import type en from "../en/landing";

const landing: typeof en = {
  metaTitle: "SyntheticLab：ユーザーより先に、AIテスターがあなたのサイトを試します",
  metaDescription:
    "ウェブサイトといくつかのタスクを登録するだけ。AIテスターが実際のブラウザで試し、つまずいた問題をスクリーンショット、再生、改善案と一緒に届けます。",
  signIn: "ログイン",
  startFree: "無料で始める",
  headlineBefore: "ユーザーより",
  headlineEmphasis: "先に",
  headlineAfter: "、AIテスターがあなたのサイトを試します。",
  subhead:
    "サイトといくつかのタスクを登録してください。さまざまな背景を持つAIテスターが実際のブラウザで試します。つまずいた問題を、その画面、再生、改善案と一緒にお届けします。",
  heroCta: "ベータ期間中は無料で始める",

  exampleLabel: "実際のテスト",
  exampleSite: "意図的にバグを仕込んだSauce Labsの練習用ショップ",
  task: "「商品を価格の安い順に並べ替える」",
  tester: "Somchai、初めてネットで買い物をする元教師",
  steps: [
    { n: "01", action: "「Price (low to high)」を選択", thought: "「『Name (A to Z)』というドロップダウンがあるので、これが並べ替えのはずです。」" },
    { n: "03", action: "もう一度選択", thought: "「前の選択が反映されていません…まだName (A to Z)のままです。」" },
    { n: "04–13", action: "…さらに10回", thought: "「安い順を選んでも、並べ替えがName (A to Z)のまま動きません。」" },
    { n: "14", action: "断念", thought: "「商品はまだ価格ではなく名前の順に並んでいます。」" },
  ],
  issueLabel: "課題 #1",
  severity: "阻害",
  category: "不具合",
  issueTitle: "価格の安い順への並べ替えが反映されない",
  issueMeta: "テスター3人中3人 · /inventory.html",
  fixLabel: "改善案",
  fix: "「Price (low to high)」を選ぶと商品一覧が正しく並べ替わるように、並べ替え機能を修正する。",
  exampleNote: "テスト実行の実際の出力を短くし、英語から翻訳したものです。テスターはAIによるシミュレーションで、実際の顧客ではありません。",

  howTitle: "仕組み",
  how: [
    { title: "サイトとタスクを登録", body: "あなたのウェブサイト（またはステージング版）と、「価格を調べる」「アカウントを作る」のような普段の言葉でのタスク。" },
    { title: "AIテスターが試す", body: "それぞれ異なるタイプの人物を演じる最大8人のテスターが、実際のブラウザで操作します。危険なクリックはあなたの承認を待ちます。" },
    { title: "問題を受け取る", body: "起きた画面、ステップごとの再生、改善案が付いた、重要度順の課題。修正したら再実行して確認できます。" },
  ],

  catchesTitle: "見つけられるもの",
  catches: [
    "書いてあるとおりに動かないボタン、リンク、絞り込み",
    "正しい入力を拒む、または誤った入力を受け付けるフォーム",
    "見つけられないページと、ユーザーが諦める場所",
  ],
  missesTitle: "まだ見つけられないもの",
  misses: ["ビジュアルデザインやレイアウトの問題", "タスクを止めない価格や内容の誤り", "実際のユーザーのうち何人が問題に遭遇するか"],
  missesNote: "ボット対策のあるサイトでは、テスターを通過させる設定が必要です。方法はウェブサイト設定に表示されます。",

  freeBeta: "ベータ期間中は無料です。",
  createAccount: "アカウントを作成",
  footer: "SyntheticLab by Nexus Code",
  terms: "利用規約",
  privacy: "プライバシー",
};
export default landing;
