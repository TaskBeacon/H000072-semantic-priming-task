import {
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  next_trial_id,
  parsePsyflowConfig,
  reset_trial_counter,
  set_trial_context,
  type CompiledTrial,
  type ReducedTrialRow
} from "psyflow-web";
import { runTrial } from "./src/run_trial";
import {
  parseStimuliCsv,
  plans,
  resolveCounterbalance,
  summary,
  type StimulusRow,
  type TrialPlan
} from "./src/utils";

type Settings = TaskSettings & Record<string, unknown>;
const TASK_ID = "H000072-semantic-priming-task";

async function loadTask() {
  const [configResponse, stimuliResponse] = await Promise.all([
    fetch(new URL("./config/config.yaml", import.meta.url)),
    fetch(new URL("./assets/stimuli.csv", import.meta.url))
  ]);
  if (!configResponse.ok || !stimuliResponse.ok) {
    throw new Error("Failed to load semantic priming task assets");
  }
  return {
    parsed: parsePsyflowConfig(await configResponse.text(), import.meta.url),
    rows: parseStimuliCsv(await stimuliResponse.text())
  };
}

function waitScreen(
  stimBank: StimBank,
  id: string,
  stimId: string,
  index: number,
  values?: (rows: ReducedTrialRow[]) => Record<string, unknown>
): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: id,
    block_id: id,
    trial_index: index,
    condition: id
  });
  trial.excludeFromReduced();
  const unit = trial.unit(id).addStim(
    values
      ? (_snapshot, runtime) =>
          stimBank.get_and_format(stimId, values(runtime.getReducedRows()))
      : stimBank.get(stimId)
  );
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    valid_keys: ["space"],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: stimId
  });
  unit.waitAndContinue({ keys: ["space"] });
  return trial.build();
}

function compileTrial(
  settings: Settings,
  stimBank: StimBank,
  plan: TrialPlan,
  blockId: string
) {
  const trial = new TrialBuilder({
    trial_id: next_trial_id(),
    block_id: blockId,
    trial_index: plan.trial_index_in_block,
    condition: plan.condition
  });
  runTrial(trial, plan, { settings, stimBank });
  return trial.build();
}

export function buildTrials(
  settings: Settings,
  stimBank: StimBank,
  rows: StimulusRow[]
) {
  reset_trial_counter();
  const listName = resolveCounterbalance(
    settings.subject_id,
    settings.counterbalance_list
  );
  const seed = Number(settings.random_seed ?? 72072);
  const keys = settings.key_list as string[];
  const practice = plans(rows, { practice: true, listName, seed, keys });
  const scored = plans(rows, {
    practice: false,
    listName,
    seed,
    keys,
    itemLimit: Number(settings.scored_item_limit ?? 24)
  });
  const trials = [
    waitScreen(stimBank, "instruction", "instruction", -2),
    ...practice.map((plan) =>
      compileTrial(settings, stimBank, plan, "practice")
    ),
    waitScreen(stimBank, "practice_summary", "practice_summary", -1),
    ...scored.map((plan) => compileTrial(settings, stimBank, plan, "scored"))
  ];
  trials.push(
    waitScreen(stimBank, "good_bye", "good_bye", 9999, (reducedRows) => {
      const result = summary(reducedRows);
      const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
      return {
        accuracy: percent(result.accuracy),
        word_accuracy: percent(result.word_accuracy),
        nonword_accuracy: percent(result.nonword_accuracy),
        priming_effect: result.priming_effect_ms === null ? "N/A" : result.priming_effect_ms.toFixed(0) + " ms"
      };
    })
  );
  return trials;
}

export async function main(root: HTMLElement) {
  const { parsed, rows } = await loadTask();
  const settings = TaskSettings.from_dict(parsed.task_config) as Settings;
  settings.triggers = parsed.trigger_config;
  const stimBank = new StimBank(parsed.stim_config);
  return mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: "Semantic Priming Task",
    task_description:
      "Browser companion for canonical T000072 semantic priming.",
    settings,
    subInfo: new SubInfo(parsed.subform_config),
    stimBank,
    buildTrials: () => buildTrials(settings, stimBank, rows)
  });
}

export default main;
