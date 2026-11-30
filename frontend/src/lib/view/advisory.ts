// The words that mark the model's risks, kept in one place so the client page and the report
// cannot drift apart.

export const ADVISORY_HEADING = "Advisory risks";
export const ADVISORY_MARK = "Advisory, unproven.";
export const ADVISORY_SENTENCE =
  "A model picked these from a fixed list of risk types. On this project's evals a table of rules did better than the model, so read them as things to look at, not things to do.";
export const EVAL_LINK_TEXT = "See the eval result";
export const EVAL_PATH = "/evals";

export const RISKS_UNAVAILABLE_TITLE = "Risks unavailable today";
export const RISKS_UNAVAILABLE_WHY =
  "The model's answer did not pass its checks, so it was dropped, not repaired. The fixes do not depend on it.";
export const NO_RISKS_TODAY = "No advisory risks today. The model raised nothing for this client.";
export const ALL_RISKS_HANDLED =
  "Every advisory risk is handled. Each one comes back after thirty days, or when you reopen it.";

// A client's page calls the same things suggestions: the heading, the two notes beside the
// section headings, and what the list says when it is empty.
export const SUGGESTIONS_HEADING = "Suggestions";
export const RULES_HEADING = "Needs action";
export const RULES_LINE = "Confirmed problems, found by rules. Each has one known fix.";
export const RULES_TIP =
  "Found by fixed rules, not by AI. Each one is a known problem with a known fix, and the result is the same every time the check runs. Do these first.";
export const SUGGESTIONS_LINE =
  "Possible risks, picked by an AI model. Worth a look, not instructions.";
export const SUGGESTIONS_TIP =
  "Picked by an AI model reading this client's records and figures. They are judgement calls, not confirmed problems, and the model can be wrong. Use them as prompts to look closer. Mark one as handled and it stays away for 30 days.";
export const SPLIT_LINK_TEXT = "Why the split";
export const NO_FIXES_TODAY = "Nothing to fix today. Every rule passed.";
export const SUGGESTIONS_UNAVAILABLE_TITLE = "Suggestions unavailable today";
export const NO_SUGGESTIONS_TODAY =
  "No suggestions today. The model raised nothing for this client.";
export const ALL_SUGGESTIONS_HANDLED =
  "Every suggestion is handled. Each one comes back after thirty days, or when you reopen it.";
