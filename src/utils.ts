import type { ReducedTrialRow } from "psyflow-web";

export interface StimulusRow {
  phase: "practice" | "scored";
  item_id: string;
  related_prime: string;
  unrelated_prime: string;
  target: string;
  nonword: string;
  fas: number;
}

export interface TrialPlan {
  condition: string;
  condition_id: string;
  item_id: string;
  prime: string;
  target: string;
  lexicality: "word" | "nonword";
  relation: "related" | "unrelated" | "none";
  correct_key: "f" | "j";
  fas: number;
  counterbalance_list: "A" | "B";
  is_practice: boolean;
  trial_index_in_block: number;
}

export function parseStimuliCsv(text: string): StimulusRow[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const header = lines.shift()?.split(",") ?? [];
  const required = [
    "phase",
    "item_id",
    "related_prime",
    "unrelated_prime",
    "target",
    "nonword",
    "fas"
  ];
  if (required.some((field) => !header.includes(field))) {
    throw new Error("Semantic priming stimulus CSV is missing required columns");
  }
  return lines.map((line) => {
    const cells = line.split(",");
    const value = (name: string) => cells[header.indexOf(name)] ?? "";
    const phase = value("phase");
    if (phase !== "practice" && phase !== "scored") {
      throw new Error(`Invalid stimulus phase: ${phase}`);
    }
    return {
      phase,
      item_id: value("item_id"),
      related_prime: value("related_prime"),
      unrelated_prime: value("unrelated_prime"),
      target: value("target"),
      nonword: value("nonword"),
      fas: Number(value("fas"))
    };
  });
}

export function resolveCounterbalance(
  subjectId: unknown,
  fallback: unknown = "A"
): "A" | "B" {
  const digits = String(subjectId ?? "").replace(/\D/g, "");
  if (digits) return Number(digits) % 2 === 1 ? "A" : "B";
  return String(fallback).toUpperCase() === "B" ? "B" : "A";
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  let state = seed >>> 0;
  const random = () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function plans(
  rows: StimulusRow[],
  options: {
    practice: boolean;
    listName: "A" | "B";
    seed: number;
    itemLimit?: number;
  }
): TrialPlan[] {
  const selected = rows
    .filter((row) => row.phase === (options.practice ? "practice" : "scored"))
    .slice(0, options.itemLimit);
  const records = selected.flatMap((row, rowIndex) => {
    const relatedOnA = rowIndex % 2 === 0;
    const relation: "related" | "unrelated" =
      relatedOnA === (options.listName === "A") ? "related" : "unrelated";
    const wordPrime =
      relation === "related" ? row.related_prime : row.unrelated_prime;
    const nonwordPrime =
      relation === "related" ? row.unrelated_prime : row.related_prime;
    return [
      {
        item_id: row.item_id,
        prime: wordPrime,
        target: row.target,
        lexicality: "word" as const,
        relation,
        correct_key: "f" as const,
        fas: row.fas
      },
      {
        item_id: row.item_id,
        prime: nonwordPrime,
        target: row.nonword,
        lexicality: "nonword" as const,
        relation: "none" as const,
        correct_key: "j" as const,
        fas: row.fas
      }
    ];
  });
  return seededShuffle(records, options.seed + (options.practice ? 1 : 100)).map(
    (record, index) => {
      const condition = `${record.lexicality}_${record.relation}`;
      return {
        ...record,
        condition,
        condition_id: condition,
        counterbalance_list: options.listName,
        is_practice: options.practice,
        trial_index_in_block: index
      };
    }
  );
}

const truthy = (value: unknown) =>
  value === true || String(value).toLowerCase() === "true";

export function summary(rows: ReducedTrialRow[]) {
  const scored = rows.filter((row) => !truthy(row.is_practice));
  const accuracy = (subset: ReducedTrialRow[]) =>
    subset.length
      ? subset.filter((row) => truthy(row.correct)).length / subset.length
      : 0;
  const meanCorrectRt = (subset: ReducedTrialRow[]) => {
    const values = subset
      .filter((row) => truthy(row.correct))
      .map((row) => Number(row.response_rt))
      .filter(Number.isFinite);
    return values.length
      ? values.reduce((total, value) => total + value, 0) / values.length
      : 0;
  };
  const words = scored.filter((row) => row.lexicality === "word");
  const nonwords = scored.filter((row) => row.lexicality === "nonword");
  const related = scored.filter((row) => row.relation === "related");
  const unrelated = scored.filter((row) => row.relation === "unrelated");
  const relatedRt = meanCorrectRt(related);
  const unrelatedRt = meanCorrectRt(unrelated);
  return {
    accuracy: accuracy(scored),
    word_accuracy: accuracy(words),
    nonword_accuracy: accuracy(nonwords),
    related_rt_ms: relatedRt * 1000,
    unrelated_rt_ms: unrelatedRt * 1000,
    priming_effect_ms: (unrelatedRt - relatedRt) * 1000
  };
}
