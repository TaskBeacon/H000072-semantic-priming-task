import {
  set_trial_context,
  type StimBank,
  type TaskSettings,
  type TrialBuilder,
  type TrialSnapshot
} from "psyflow-web";
import type { TrialPlan } from "./utils";

type Settings = TaskSettings & Record<string, unknown>;

const duration = (settings: Settings, key: string, fallback: number) => {
  const value = Number(settings[key]);
  return Number.isFinite(value) ? value : fallback;
};

const triggerMap = (settings: Settings) => {
  const triggers = settings.triggers as Record<string, unknown>;
  return ((triggers?.map && typeof triggers.map === "object")
    ? triggers.map
    : triggers) as Record<string, number>;
};

const targetResponse = (snapshot: TrialSnapshot) => {
  const value = snapshot.units.target?.response;
  return typeof value === "string" && value ? value : null;
};

export function runTrial(
  trial: TrialBuilder,
  plan: TrialPlan,
  options: { settings: Settings; stimBank: StimBank }
) {
  const { settings, stimBank } = options;
  const triggers = triggerMap(settings);
  const keys = settings.key_list as string[];
  const responses = { [keys[0]]: triggers.response_word, [keys[1]]: triggers.response_nonword };
  Object.entries({ ...plan, phase: "target", block_idx: plan.is_practice ? -1 : 0,
    subject_id: settings.subject_id, run_mode: settings.preview_mode === "demo" ? "demo" : "human" }).forEach(([key, value]) =>
    trial.setTrialState(key, value)
  );

  const context = (
    unit: any,
    phase: string,
    deadline: number,
    keys: string[],
    stimId: string
  ) =>
    set_trial_context(unit, {
      trial_id: trial.trial_id,
      phase,
      deadline_s: deadline,
      valid_keys: keys,
      block_id: trial.block_id,
      condition_id: plan.condition_id,
      task_factors: { ...plan, stage: phase },
      stim_id: stimId
    });

  const fixationDuration = duration(settings, "fixation_duration", 0.5);
  const fixation = trial.unit("fixation").addStim(stimBank.get("fixation"));
  context(fixation, "fixation", fixationDuration, [], "fixation");
  fixation.show({
    duration: fixationDuration,
    onset_trigger: triggers.fixation
  }).to_dict();

  const primeDuration = duration(settings, "prime_duration", 0.15);
  const prime = trial
    .unit("prime")
    .addStim(stimBank.rebuild("prime", { text: plan.prime.toUpperCase() }));
  context(prime, "prime", primeDuration, [], `prime_${plan.item_id}`);
  prime.show({
    duration: primeDuration,
    onset_trigger:
      plan.lexicality === "nonword"
        ? triggers.prime_nonword_trial
        : triggers[`prime_${plan.relation}`]
  }).to_dict();

  const isiDuration = duration(settings, "isi_duration", 0.05);
  const isi = trial.unit("isi").addStim(stimBank.get("blank"));
  context(isi, "isi", isiDuration, [], "blank");
  isi.show({ duration: isiDuration, onset_trigger: triggers.isi }).to_dict();

  const responseWindow = duration(settings, "response_window", 3);
  const target = trial
    .unit("target")
    .addStim(stimBank.rebuild("target", { text: plan.target.toLowerCase() }));
  context(
    target,
    "target",
    responseWindow,
    keys,
    `target_${plan.item_id}`
  );
  target.captureResponse({
    keys: keys,
    correct_keys: [plan.correct_key],
    duration: responseWindow,
    onset_trigger: triggers[`target_${plan.lexicality}`],
    response_trigger: responses,
    timeout_trigger: triggers.timeout,
    terminate_on_response: true
  }).set_state({
    response_trigger: (s:TrialSnapshot) => responses[targetResponse(s) ?? ""] ?? null,
    timeout_trigger: (s:TrialSnapshot) => s.units.target.timeout_triggered ? triggers.timeout : null
  }).to_dict();

  const feedbackDuration = duration(settings, "feedback_duration", 0.5);
  const feedback = trial
    .unit("practice_feedback")
    .addStim((snapshot) => {
      const response = targetResponse(snapshot);
      return stimBank.get(
        response === null
          ? "feedback_timeout"
          : response === plan.correct_key
          ? "feedback_correct"
          : "feedback_incorrect"
      );
    })
    .when(() => plan.is_practice);
  context(
    feedback,
    "feedback",
    feedbackDuration,
    [],
    "practice_feedback"
  );
  feedback.show({
    duration: feedbackDuration,
    onset_trigger: triggers.feedback
  }).to_dict();

  const itiDuration = duration(settings, "iti_duration", 1.5);
  const iti = trial.unit("iti").addStim(stimBank.get("blank"));
  context(iti, "iti", itiDuration, [], "blank");
  iti.show({ duration: itiDuration, onset_trigger: triggers.iti }).to_dict();

  trial.finalize((snapshot, _runtime, helpers) => {
    const response = targetResponse(snapshot);
    const correct = response === plan.correct_key;
    helpers.setTrialState("response_key", response ?? "");
    helpers.setTrialState("response_rt", response ? snapshot.units.target?.rt ?? null : null);
    helpers.setTrialState("correct", correct);
    helpers.setTrialState(
      "outcome",
      response === null ? "timeout" : correct ? "correct" : "incorrect"
    );
  });
  return trial;
}

export { runTrial as run_trial };
export default runTrial;
