interface WorksheetControlsProps {
  readonly includeAnswerKey: boolean;
  readonly onNewWorksheet: () => void;
  readonly onShowAnswersChange: (showAnswers: boolean) => void;
  readonly showAnswers: boolean;
}

export function WorksheetControls({
  includeAnswerKey,
  onNewWorksheet,
  onShowAnswersChange,
  showAnswers,
}: WorksheetControlsProps) {
  // `role="group"` is required: a bare div has no role, so its aria-label
  // would be discarded.
  return (
    <div
      className="worksheet-controls"
      role="group"
      aria-label="Worksheet controls"
    >
      <div className="worksheet-controls__buttons">
        <button
          className="generator-button"
          onClick={() => window.print()}
          type="button"
        >
          Print worksheet
        </button>
        <button className="text-button" onClick={onNewWorksheet} type="button">
          New worksheet
        </button>
      </div>

      <div className="worksheet-controls__answers">
        <p>
          {includeAnswerKey
            ? "Answer key included for printing."
            : "This worksheet has no answer key."}
        </p>
        {includeAnswerKey ? (
          <label className="check-field worksheet-answer-toggle">
            <input
              aria-describedby="worksheet-answer-toggle-description"
              aria-label="Show answers on screen"
              checked={showAnswers}
              onChange={(event) => onShowAnswersChange(event.target.checked)}
              type="checkbox"
            />
            <span>
              <strong>Show answers on screen</strong>
              <small id="worksheet-answer-toggle-description">
                The printed answer key is always on its own page.
              </small>
            </span>
          </label>
        ) : null}
      </div>
    </div>
  );
}
