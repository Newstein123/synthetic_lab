import type { ResearchLanguage } from "@/lib/domain";

const s = (n: number, one: string, other: string) => (n === 1 ? one : other);

const en = {
  reportTitle: (experiment: string, run: number) => `${experiment}: run #${run}`,
  // Rule-based findings (rules.ts)
  gapTitle: (q: number) => `Q${q} could not be fully answered`,
  gapObservation: (lacking: number, answers: number, question: string, example: string) =>
    `${lacking} of ${answers} participants said they lacked information to answer "${question}". For example: ${example}`,
  gapRecommendation:
    "Add the missing context (for example, a concept description, screenshots or price points) to the experiment and re-run it, or answer the question with real customers.",
  failedTitle: (q: number) => `Q${q} has failed simulations`,
  failedObservation: (n: number) => `${n} simulation${s(n, "", "s")} for this question failed after retries, so these perspectives are missing.`,
  failedRecommendation: "Re-run the experiment before relying on findings for this question.",
  repetitiveTitle: "Some participants gave near-identical answers",
  repetitiveObservation: (n: number) =>
    `${n} pair${s(n, "", "s")} of responses to the same question are highly similar, so these personas may not represent distinct perspectives.`,
  repetitiveRecommendation: "Review the personas involved and make their profiles more distinct before drawing conclusions.",
  inconsistentTitle: "Some responses are inconsistent with their persona",
  inconsistentObservation: (n: number) =>
    `${n} response${s(n, " was", "s were")} flagged as out of character, self-contradictory or containing invented facts.`,
  inconsistentRecommendation: "Treat findings that rely only on these responses with extra caution.",
  repetitiveFlag: (pct: number) => `Nearly identical to another participant's answer (${pct}% overlap)`,
  taskFailedTitle: (q: number, failed: number, tries: number) => `Q${q} task not completed by ${failed} of ${tries} participants`,
  taskFailedObservation: (task: string, who: string) => `"${task}" was not completed by ${who}.`,
  outcome: (o: string) => o.replace("_", " "),
  taskFailedRecommendation:
    "Review the recorded steps and screenshots for these attempts to see where participants got stuck, then test the flow with real users.",
  repeatedTitle: "Participants repeated the same click",
  repeatedObservation: (n: number) =>
    `In ${n} task attempt(s) a participant clicked the same element 3+ times on the same page, which suggests the element did not respond as expected.`,
  repeatedRecommendation: "Check whether these controls give clear feedback when used.",
  backtrackTitle: "Participants navigated back and forth",
  backtrackObservation: (n: number) =>
    `In ${n} task attempt(s) a participant returned to a page they had just left, a common sign of unclear navigation.`,
  backtrackRecommendation: "Review the navigation labels on these pages.",
  erroredTitle: "Interactions failed repeatedly",
  erroredObservation: (n: number) => `In ${n} task attempt(s) two or more actions failed or were rejected.`,
  erroredRecommendation: "Look at the recorded errors for broken or hard-to-reach controls.",
  blockedTitle: "Some actions were blocked or denied",
  blockedObservation: (n: number) =>
    `In ${n} task attempt(s) the safety policy blocked a navigation or a reviewer denied a risky action, so the task may not reflect the full flow.`,
  blockedRecommendation: "Interpret these attempts with care.",

  // Response flags (response-validator.ts)
  ungroundedFlag: (traits: string[]) => `Cited traits are not in the persona profile: ${traits.map((t) => `"${t}"`).join(", ")}`,
  tooShortFlag: "Response is very short and may not be informative.",
  missingInfoFlag: (info: string) => `Persona lacked information: ${info}`,

  // Report warnings (run-worker.ts)
  fewParticipants: (n: number) => `Only ${n} synthetic participants were simulated; treat every pattern as anecdotal.`,
  failedResponses: (n: number) => `${n} simulated responses failed and are missing from the analysis.`,
  flaggedResponses: (n: number) => `${n} responses were flagged for quality (inconsistency, repetition or ungrounded traits).`,
  singleSource: (n: number) => `${n} findings are supported by a single synthetic participant.`,
  singleRun: "This experiment has been run once. Re-run it to check whether findings are stable.",
  pricingWarning: "Simulated price reactions are not willingness to pay.",
  usabilityWarning:
    "Task attempts were made by AI agents role-playing personas in a real browser. Completion rates show where the interface is unclear to an agent; they do not predict real users' success rates.",

  // Browser attempt summary (runner.ts)
  attemptOutcome: (outcome: string, steps: number, note: string | null) =>
    `Outcome: ${outcome.replace("_", " ")} after ${steps} step${s(steps, "", "s")}${note ? ` (${note})` : ""}.`,
  finalNote: (thought: string) => `Participant's final note: "${thought}"`,
  confusionNoted: (items: string[]) => `Confusion noted: ${items.join(" | ")}`,
  pagesVisited: (path: string) => `Pages visited: ${path}`,
  blockedAttempt: (wall: string) =>
    `Blocked: the site showed ${wall} to the AI tester, so the task could not be tried. This is not a usability problem.`,
  blockedWarning: (n: number, total: number) =>
    `${n} of ${total} task attempts were stopped by the site's bot protection and are not counted as usability problems. Let SyntheticLab through in the project's website settings, or test a staging site.`,
  allBlocked:
    "Every task attempt was stopped by the site's bot protection, so there is nothing to analyse. Let SyntheticLab through in the project's website settings, or test a staging site.",
};

const JA_OUTCOME: Record<string, string> = {
  completed: "完了",
  gave_up: "断念",
  step_limit: "ステップ上限",
  failed: "失敗",
  cancelled: "キャンセル",
  blocked: "ブロック",
};
const jaOutcome = (o: string) => JA_OUTCOME[o] ?? o.replace("_", " ");

const ja: typeof en = {
  reportTitle: (experiment, run) => `${experiment}：実行 #${run}`,
  gapTitle: (q) => `Q${q}に十分な回答が得られませんでした`,
  gapObservation: (lacking, answers, question, example) =>
    `${answers}人中${lacking}人の参加者が「${question}」に答えるための情報が足りないと述べました。例：${example}`,
  gapRecommendation:
    "不足している情報（コンセプトの説明、スクリーンショット、価格など）を実験に追加して再実行するか、実際の顧客に質問してください。",
  failedTitle: (q) => `Q${q}に失敗したシミュレーションがあります`,
  failedObservation: (n) => `この質問のシミュレーションのうち${n}件が再試行後も失敗したため、これらの視点が欠けています。`,
  failedRecommendation: "この質問の発見を判断に使う前に、実験を再実行してください。",
  repetitiveTitle: "ほぼ同じ回答をした参加者がいます",
  repetitiveObservation: (n) => `同じ質問への回答のうち${n}組が非常に似ており、これらのペルソナは異なる視点を代表していない可能性があります。`,
  repetitiveRecommendation: "結論を出す前に、該当するペルソナを見直し、プロフィールの違いをはっきりさせてください。",
  inconsistentTitle: "ペルソナと一致しない回答があります",
  inconsistentObservation: (n) => `${n}件の回答が、ペルソナらしくない、自己矛盾している、または事実を作り出しているとしてフラグ付けされました。`,
  inconsistentRecommendation: "これらの回答だけに基づく発見は、特に慎重に扱ってください。",
  repetitiveFlag: (pct) => `他の参加者の回答とほぼ同じです（重複${pct}%）`,
  taskFailedTitle: (q, failed, tries) => `Q${q}のタスクを${tries}人中${failed}人が完了できませんでした`,
  taskFailedObservation: (task, who) => `「${task}」を完了できなかった参加者：${who}。`,
  outcome: jaOutcome,
  taskFailedRecommendation:
    "これらの試行の記録されたステップとスクリーンショットを見て、参加者がどこでつまずいたかを確認し、実際のユーザーでもフローを検証してください。",
  repeatedTitle: "参加者が同じクリックを繰り返しました",
  repeatedObservation: (n) =>
    `${n}件のタスク試行で、参加者が同じページの同じ要素を3回以上クリックしました。要素が期待どおりに反応しなかった可能性があります。`,
  repeatedRecommendation: "これらの操作部品が、使ったときに分かりやすい反応を返すか確認してください。",
  backtrackTitle: "参加者がページを行ったり来たりしました",
  backtrackObservation: (n) => `${n}件のタスク試行で、参加者が直前に離れたページに戻りました。ナビゲーションが分かりにくいときによく見られる兆候です。`,
  backtrackRecommendation: "これらのページのナビゲーションのラベルを見直してください。",
  erroredTitle: "操作が繰り返し失敗しました",
  erroredObservation: (n) => `${n}件のタスク試行で、2回以上の操作が失敗または拒否されました。`,
  erroredRecommendation: "記録されたエラーを確認し、壊れている、または操作しにくい部品がないか調べてください。",
  blockedTitle: "一部の操作がブロックまたは拒否されました",
  blockedObservation: (n) =>
    `${n}件のタスク試行で、安全ポリシーがページ移動をブロックしたか、レビュー担当者がリスクのある操作を拒否したため、フロー全体を反映していない可能性があります。`,
  blockedRecommendation: "これらの試行は慎重に解釈してください。",

  ungroundedFlag: (traits) => `引用された特性がペルソナのプロフィールにありません：${traits.map((t) => `「${t}」`).join("、")}`,
  tooShortFlag: "回答が非常に短く、参考にならない可能性があります。",
  missingInfoFlag: (info) => `ペルソナに不足していた情報：${info}`,

  fewParticipants: (n) => `シミュレーションしたシンセティック参加者は${n}人だけです。すべてのパターンを逸話として扱ってください。`,
  failedResponses: (n) => `${n}件のシミュレーション回答が失敗し、分析に含まれていません。`,
  flaggedResponses: (n) => `${n}件の回答に品質のフラグ（不一致、重複、根拠のない特性）が付いています。`,
  singleSource: (n) => `${n}件の発見は、1人のシンセティック参加者だけに基づいています。`,
  singleRun: "この実験は1回しか実行されていません。発見が安定しているか確かめるため、再実行してください。",
  pricingWarning: "シミュレーションでの価格への反応は、支払意思額ではありません。",
  usabilityWarning:
    "タスクの試行は、ペルソナを演じるAIエージェントが実際のブラウザで行ったものです。完了率はインターフェースがエージェントにとって分かりにくい箇所を示しますが、実際のユーザーの成功率を予測するものではありません。",

  attemptOutcome: (outcome, steps, note) => `結果：${steps}ステップで${jaOutcome(outcome)}${note ? `（${note}）` : ""}。`,
  finalNote: (thought) => `参加者の最後のコメント：「${thought}」`,
  confusionNoted: (items) => `混乱した点：${items.join(" | ")}`,
  pagesVisited: (path) => `訪れたページ：${path}`,
  blockedAttempt: (wall) => `ブロック：サイトがAIテスターに${wall}を表示したため、タスクを試せませんでした。これはユーザビリティの問題ではありません。`,
  blockedWarning: (n, total) =>
    `${total}件中${n}件のタスク試行がサイトのボット対策で止められたため、ユーザビリティの問題には含めていません。プロジェクトのウェブサイト設定でSyntheticLabを通過させるか、ステージングサイトをテストしてください。`,
  allBlocked:
    "すべてのタスク試行がサイトのボット対策で止められたため、分析できるものがありません。プロジェクトのウェブサイト設定でSyntheticLabを通過させるか、ステージングサイトをテストしてください。",
};

/** Text the server stores with research results, in the project's research language. */
export function storedText(language: ResearchLanguage | undefined) {
  return language === "ja" ? ja : en;
}
