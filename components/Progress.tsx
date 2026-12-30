import { activeStages, stageLabel, type Stage } from "@/lib/domain";

const steps: Stage[] = [...activeStages, "DELIVERED"];
export function Progress({ stage }: { stage?: Stage | null }) {
  const current = stage ? steps.indexOf(stage) : -1;
  return (
    <ol className="progress-steps" aria-label="Processing stages">
      {steps.map((step, i) => (
        <li
          key={step}
          className={i < current ? "complete" : i === current ? "current" : ""}
          aria-current={i === current ? "step" : undefined}
        >
          <span aria-hidden="true">{i < current ? "✓" : i + 1}</span>
          {stageLabel[step]}
          {i < current && <span className="sr-only"> (completed)</span>}
        </li>
      ))}
    </ol>
  );
}
