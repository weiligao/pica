import { primaryButton, secondaryButton } from "./styles";

export interface Answer {
  label: string;
  /** What happens then. */
  what?: string;
  isBest: boolean;
  give: () => void;
}

/** The answers to a question, each with what it does. */
export function Answers({
  id,
  answers,
  isBusy,
}: {
  /** The question's: its account is in the element `question-<id>`, its text in `asked-<id>`. */
  id: string;
  answers: Answer[];
  isBusy: boolean;
}) {
  const isExplained = answers.some(({ what }) => what);
  return (
    <div
      role="group"
      aria-labelledby={`question-${id} asked-${id}`}
      className={isExplained ? "grid gap-x-6 gap-y-3 sm:grid-cols-2" : "flex flex-wrap gap-3"}
    >
      {answers.map(({ label, what, isBest, give }, i) => {
        const button = (
          <button
            key={label}
            type="button"
            className={isBest ? primaryButton : secondaryButton}
            aria-describedby={what && `answer-${id}-${i}`}
            disabled={isBusy}
            onClick={give}
          >
            {label}
          </button>
        );
        return what ? (
          <div key={label} className="space-y-1">
            {button}
            <p id={`answer-${id}-${i}`} className="break-words text-rock-600">
              {what}
            </p>
          </div>
        ) : (
          button
        );
      })}
    </div>
  );
}
