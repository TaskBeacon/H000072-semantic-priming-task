import { describe, it, expect } from "vitest";
import { parsePsyflowConfig, StimBank, TaskSettings, type ReducedTrialRow } from "psyflow-web";
import config from "../config/config.yaml?raw";
import table from "../assets/stimuli.csv?raw";
import { buildTrials } from "../main";
import { parseStimuliCsv, summary, resolveCounterbalance } from "../src/utils";

describe("Lexical decision", () => {
  it("retains only decisions and matches desktop ordering", () => {
    const parsed = parsePsyflowConfig(config, import.meta.url);
    const settings = TaskSettings.from_dict(parsed.task_config);
    settings.add_subinfo({subject_id: 101});
    settings.triggers = parsed.trigger_config;
    const trials = buildTrials(settings, new StimBank(parsed.stim_config), parseStimuliCsv(table))
      .filter(t => !t.exclude_from_reduced);
    expect(trials).toHaveLength(54);
    expect(trials.every(t => t.units.every(unit => unit.export_to_reduced))).toBe(true);
    expect(trials.slice(6,11).map(t => t.trial_state.item_id)).toEqual(["S14","S08","S02","S01","S01"]);
    expect(trials.filter(t => t.condition === "word_related" && !t.trial_state.is_practice)).toHaveLength(12);
    expect(resolveCounterbalance(102)).toBe("B");
    expect(resolveCounterbalance("sim002", "A")).toBe("A");
  });
  it("leaves unavailable contrasts missing", () => {
    const r = {lexicality:"word", relation:"related", correct:true, response_rt:.38};
    const rows = [{}, {...r, is_practice:true}, r, {...r, relation:"unrelated", correct:false}] as ReducedTrialRow[];
    expect(summary(rows).accuracy).toBe(.5);
    expect(summary(rows).priming_effect_ms).toBeNull();
    rows.push({...r, relation:"unrelated", response_rt:.5} as ReducedTrialRow);
    expect(summary(rows).priming_effect_ms).toBeCloseTo(120);
  });
});
