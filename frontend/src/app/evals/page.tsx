import type { Metadata } from "next";
import type { ReactElement } from "react";
import { PageFrame, ServiceStrip } from "@/components/chrome";
import { type DataRow, DataTable } from "@/components/data-table";
import { AiTag, MetChip, RuleTag } from "@/components/parts";
import { LIMIT } from "@/content/limit";
import { repositoryUrl } from "@/lib/server/env";
import {
  EVAL_SUMMARY,
  type EvalSummary,
  MEASURES,
  type MeasureName,
  type SetTotals,
  barWords,
  casesFact,
  coverageNote,
  harmfulWords,
  measureLabel,
  missedSentence,
  modelScore,
  notInUseSentence,
  promptNumber,
  score,
} from "@/lib/view/evals";
import { formatCount, formatDay } from "@/lib/view/format";

export const metadata: Metadata = { title: "Why rules" };

/** A measure in the words of someone who has not read the rubric. */
const PLAIN: Record<MeasureName, string> = {
  harmful: "Raised something harmful",
  coverage: "Found the risks that mattered",
  precision: "Was right when it spoke",
  stability: "Gave the same answer every run",
};

/** Harmful first: it is the bar that decided the product. */
const ORDER: readonly MeasureName[] = ["harmful", "coverage", "precision", "stability"];

function plainNote(name: MeasureName, summary: EvalSummary): string {
  const bar = barWords(summary.measures[name].bar);
  return name === "harmful"
    ? `Out of ${formatCount(summary.case_runs)} case-runs. The bar is ${bar}.`
    : `${measureLabel(name)}. The bar is ${bar}.`;
}

function plainScore(value: number, name: MeasureName): string {
  return name === "harmful" ? formatCount(value) : score(value);
}

function barRows(summary: EvalSummary): DataRow[] {
  return MEASURES.map((name) => ({
    key: name,
    cells: [
      measureLabel(name),
      barWords(summary.measures[name].bar),
      modelScore(name, summary),
      <MetChip key="result" met={summary.measures[name].met} />,
    ],
  }));
}

function setRows(label: string, totals: SetTotals, runs: number): DataRow[] {
  const set = `${label} (${totals.cases})`;
  return [
    {
      key: `${label}-coverage`,
      cells: [set, "Coverage", score(totals.coverage), score(totals.baseline_coverage)],
    },
    {
      key: `${label}-precision`,
      cells: [set, "Precision", score(totals.precision), score(totals.baseline_precision)],
    },
    {
      key: `${label}-harmful`,
      cells: [
        set,
        "Harmful",
        harmfulWords(totals.harmful, { cases: totals.cases, runs, stability: totals.stability }),
        // The rules give the same list every run, so they are counted once for each case.
        `${formatCount(totals.baseline_harmful)} in ${totals.cases} cases`,
      ],
    },
  ];
}

function notInUseRows(summary: EvalSummary): DataRow[] {
  return summary.not_in_use.map((entry) => ({
    key: entry.prompt_version,
    cells: [
      `Prompt version ${promptNumber(entry.prompt_version)}`,
      score(entry.coverage),
      score(entry.precision),
      harmfulWords(entry.harmful, {
        cases: summary.cases,
        runs: summary.runs,
        stability: entry.stability,
      }),
      score(entry.stability),
    ],
  }));
}

export default function Page(): ReactElement {
  const summary = EVAL_SUMMARY;
  const source = repositoryUrl();
  const answers = "Every answer is in the repository.";
  return (
    <PageFrame strip={<ServiceStrip />}>
      <h1 className="t-title">Rules decide what to fix. The model only suggests.</h1>
      <p className="t-lead mt-4 max-w-lead text-ink-2">
        Before writing a prompt, I built a test: {summary.cases} client situations, each run{" "}
        {summary.runs === 3 ? "three" : formatCount(summary.runs)} times. A model and a plain table
        of rules were both asked which risks to raise.
      </p>
      <ul className="t-small mt-6 flex flex-col gap-2.5 text-ink-2">
        <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <RuleTag />A solid line means a rule found it. Same answer every time.
        </li>
        <li className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <AiTag />A dashed line means the model picked it. It can be wrong.
        </li>
      </ul>

      <table className="mt-11 w-full border-collapse text-left">
        <caption className="sr-only">The four bars: rules beside the model</caption>
        <thead>
          <tr className="t-small border-b border-line text-ink-2">
            <th scope="col" className="pb-2.5 font-medium">
              <span className="sr-only">Measure</span>
            </th>
            <th scope="col" className="w-20 pb-2.5 text-right font-medium wide:w-28">
              <span className="rule-under">Rules</span>
            </th>
            <th scope="col" className="w-20 pb-2.5 pl-4 text-right font-medium wide:w-28">
              <span className="ai-under">Model</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {ORDER.map((name, index) => (
            <tr key={name} className={index > 0 ? "border-t border-line" : undefined}>
              <th scope="row" className="py-4.5 pr-4 font-normal">
                <span className="t-name block">{PLAIN[name]}</span>
                <span className="t-small mt-1 block text-ink-2">{plainNote(name, summary)}</span>
              </th>
              <td className="t-figure py-4.5 text-right">
                {plainScore(summary.rules_only[name], name)}
              </td>
              <td
                className={`t-figure py-4.5 pl-4 text-right ${summary.measures[name].met ? "" : "text-error"}`}
              >
                {plainScore(summary.measures[name].value, name)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-14 flex max-w-detail flex-col gap-8">
        <section aria-labelledby="ship-heading">
          <h2 id="ship-heading" className="t-heading">
            So the rules ship
          </h2>
          <p className="mt-2 text-ink-2">
            The evals were written before the prompt. The model found slightly more, and{" "}
            {formatCount(summary.measures.harmful.value)} times it raised something the test marks
            as harmful: advice that would be wrong or damaging to act on. One harmful suggestion
            costs more than a missed one, so everything under Needs action comes from a rule. The
            model&apos;s picks appear separately, as Suggestions.
          </p>
        </section>
        <section aria-labelledby="limit-heading">
          <h2 id="limit-heading" className="t-heading">
            What this does not prove
          </h2>
          <p className="mt-2 text-ink-2">
            {formatCount(summary.cases)} cases is a small test, and no deliverability specialist
            wrote or reviewed the expected answers. That review, on real domains, is the next step.
          </p>
          <p className="mt-2 text-ink-2">{LIMIT}</p>
        </section>
      </div>

      <div className="mt-14 flex flex-col gap-10 border-t border-line pt-10">
        <section aria-labelledby="bars-heading">
          <h2 id="bars-heading" className="t-heading">
            The four bars
          </h2>
          <DataTable
            caption="The four bars and the model's score on each"
            columns={["Measure", "Bar", "Model", "Result"]}
            rows={barRows(summary)}
            numeric={[1, 2]}
          />
          <p className="measure mt-3 font-medium">{missedSentence(summary)}</p>
          <p className="measure mt-1 text-ink-2">{coverageNote(summary)}</p>
          <p className="t-small measure mt-1 text-ink-2">
            {formatCount(summary.dropped)} of the {formatCount(summary.case_runs)} answers failed
            their checks and were dropped.
          </p>
        </section>

        <section aria-labelledby="sets-heading">
          <h2 id="sets-heading" className="t-heading">
            By set, beside rules alone
          </h2>
          <DataTable
            caption="Each set's scores for the model and for rules alone"
            columns={["Set", "Measure", "Model", "Rules only"]}
            rows={[
              ...setRows("Table cases", summary.sets.table, summary.runs),
              ...setRows("Open cases", summary.sets.open, summary.runs),
            ]}
            numeric={[2, 3]}
          />
          <p className="measure mt-3 text-ink-2">
            On the table cases the labels are the rules table&apos;s own output, so rules alone
            score full marks there by construction.
          </p>
          <p className="measure mt-1 text-ink-2">
            {summary.better_than_baseline_on_open
              ? "On the open cases the model did better than rules alone, by the rule the harness uses for that."
              : "On the open cases the model did not do better than rules alone, by the rule the harness uses for that."}
          </p>
          <p className="t-small measure mt-1 text-ink-2">
            Rules only is the rubric&apos;s bands applied by code, with no model. It gives the same
            list on every run, so it is counted once for each case.
          </p>
        </section>

        <section aria-labelledby="not-in-use-heading">
          <h2 id="not-in-use-heading" className="t-heading">
            Not in use
          </h2>
          <DataTable
            caption="Prompt versions that were measured and are not in use"
            columns={["Prompt version", "Coverage", "Precision", "Harmful", "Stability"]}
            rows={notInUseRows(summary)}
            numeric={[1, 2, 3, 4]}
          />
          <p className="measure mt-3 text-ink-2">
            {summary.not_in_use.map((entry) => notInUseSentence(entry, summary)).join(" ")} Did
            worse than the version in use. Why is not established.
          </p>
        </section>

        <section aria-labelledby="labels-heading" className="measure">
          <h2 id="labels-heading" className="t-heading">
            Where the labels came from
          </h2>
          <p className="mt-2 text-ink-2">
            Drafted by AI against a written rubric and public guidance, and reviewed by the engineer
            who built the original system. Not written or reviewed by a deliverability specialist.
          </p>
        </section>
      </div>

      <p className="t-small mt-14 border-t border-line pt-5 text-ink-2">
        Model {summary.model} at temperature 0, prompt version{" "}
        {promptNumber(summary.prompt_version)}, recorded {formatDay(summary.recorded_at)}. Cases:{" "}
        {casesFact(summary)}. Scored in code, with no model judging the answers.{" "}
        {source ? (
          <a href={source} className="link">
            {answers}
          </a>
        ) : (
          answers
        )}
      </p>
    </PageFrame>
  );
}
