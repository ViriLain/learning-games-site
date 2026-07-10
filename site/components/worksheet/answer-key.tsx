import type { ReactNode } from "react";

interface AnswerKeyProps {
  readonly children: ReactNode;
  readonly visible: boolean;
}

export function AnswerKey({ children, visible }: AnswerKeyProps) {
  return (
    <section
      aria-hidden={visible ? "false" : "true"}
      aria-label="Answer key"
      className={`answer-key${visible ? "" : " answer-key--screen-hidden"}`}
    >
      <header className="answer-key__heading">
        <p className="eyebrow">For the grown-ups</p>
        <h2>Answer key</h2>
      </header>
      <div className="answer-key__grid">{children}</div>
    </section>
  );
}
