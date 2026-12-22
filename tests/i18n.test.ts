import { describe, expect, it } from "vitest";
import { outputLanguage } from "@/lib/ai/prompts/language";
import { mentionedNames } from "@/lib/ai/claims";
import { quoteAppears } from "@/lib/ai/research-analyzer";
import { checkResponse } from "@/lib/ai/response-validator";
import type { PersonaProfile } from "@/lib/domain";
import { experimentTemplate } from "@/lib/domain";
import { findRepetitiveResponses } from "@/lib/research/diversity";
import { storedText } from "@/lib/research/stored-text";
import { contentWords, coverage } from "@/lib/research/text";
import { pickLocale } from "@/i18n/config";
import { fmt, plural } from "@/i18n/format";
import en from "@/i18n/messages/en";
import ja from "@/i18n/messages/ja";

const persona: PersonaProfile = {
  name: "佐藤 健太",
  occupation: "IT企業のプロジェクトマネージャー",
  age_range: "30代",
  experience_level: "intermediate",
  technical_knowledge: "high",
  budget_sensitivity: "medium",
  background: "共働きで、家計はエクセルで管理している。",
  goals: ["夫婦で家計を共有したい"],
  motivations: ["子供の進学資金を貯める"],
  pain_points: ["エクセルを夫婦で同時に編集できない"],
  preferences: ["自動連携"],
  decision_factors: ["セキュリティ"],
  behavioral_traits: ["慎重"],
};

describe("locale selection", () => {
  it("prefers the cookie, then the browser language, then English", () => {
    expect(pickLocale("ja", "en-US")).toBe("ja");
    expect(pickLocale(undefined, "ja-JP,ja;q=0.9,en;q=0.8")).toBe("ja");
    expect(pickLocale("fr", "de-DE,fr;q=0.5")).toBe("en");
    expect(pickLocale(undefined, null)).toBe("en");
  });

  it("fills placeholders and plurals", () => {
    expect(fmt("{a} of {b}", { a: 2, b: 3 })).toBe("2 of 3");
    expect(plural({ one: "{count} persona", other: "{count} personas" }, 1)).toBe("1 persona");
    expect(plural({ one: "{count} persona", other: "{count} personas" }, 3)).toBe("3 personas");
  });

  it("has a Japanese entry for every English key", () => {
    const keys = (o: object, p = ""): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(ja).sort()).toEqual(keys(en).sort());
  });
});

describe("Japanese research text", () => {
  it("finds content tokens in Japanese, which has no spaces", () => {
    expect(contentWords("エクセルを夫婦で同時に編集できない").size).toBeGreaterThan(3);
    expect(coverage("エクセルを同時に編集できない", "エクセルを夫婦で同時に編集できない")).toBeGreaterThan(0.6);
  });

  it("does not flag a normal Japanese answer as too short or ungrounded", () => {
    const flags = checkResponse(
      {
        response: "いまはエクセルで管理していますが、妻と同時に編集できないので不便です。",
        reasoning: "",
        relevant_traits: ["エクセルを夫婦で同時に編集できない"],
        concerns: [],
        missing_information: null,
        sentiment: "negative",
        self_reported_confidence: "medium",
        stimulus_refs: [],
      } as Parameters<typeof checkResponse>[0],
      persona,
      "ja",
    );
    expect(flags.map((f) => f.code)).toEqual([]);
  });

  it("still flags a very short Japanese answer, in Japanese", () => {
    const flags = checkResponse(
      { response: "わかりません。", reasoning: "", relevant_traits: ["慎重"], concerns: [], missing_information: null, sentiment: "neutral", self_reported_confidence: "low", stimulus_refs: [] } as Parameters<typeof checkResponse>[0],
      persona,
      "ja",
    );
    expect(flags).toContainEqual({ code: "too_short", message: storedText("ja").tooShortFlag });
  });

  it("detects near-identical Japanese answers", () => {
    const text = "月額料金は高すぎると感じます。無料トライアルがないと契約できません。";
    const groups = findRepetitiveResponses([
      { id: "a", questionKey: "0", text },
      { id: "b", questionKey: "0", text: text.replace("高すぎる", "少し高い") },
    ]);
    expect(groups.length).toBe(1);
  });

  it("matches Japanese names and 「」 quotes", () => {
    expect(mentionedNames("佐藤 健太さんは価格に懸念を示した。", ["佐藤 健太", "鈴木 美咲"])).toEqual(["佐藤 健太"]);
    expect(quoteAppears("「妻と同時に編集できない」", "エクセルですが、妻と同時に編集できないので不便です。")).toBe(true);
  });

  it("asks Gemini for Japanese only for Japanese projects", () => {
    expect(outputLanguage("en")).toBe("");
    expect(outputLanguage(undefined)).toBe("");
    expect(outputLanguage("ja")).toContain("日本語");
  });

  it("uses Japanese templates for Japanese projects", () => {
    const t = experimentTemplate("usability_test", "ja");
    expect(t.questions[0]).toBe("プロダクトの料金を調べてください。");
    expect(t.successCriteria).toHaveLength(t.questions.length);
    expect(experimentTemplate("problem_discovery", "en").successCriteria).toEqual([]);
  });
});
