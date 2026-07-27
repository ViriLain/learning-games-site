import type { ReactNode } from "react";

interface AnswerKeyProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly visible: boolean;
}

export function AnswerKey({
  children,
  className,
  visible,
}: AnswerKeyProps) {
  const classes = `answer-key${className ? ` ${className}` : ""}${
    visible ? "" : " answer-key--screen-hidden"
  }`;

  return (
    <section
      aria-label="Answer key"
      className={classes}
    >
      <header className="answer-key__heading">
        <p className="eyebrow">For the grown-ups</p>
        <h2>Answer key</h2>
      </header>
      <div className="answer-key__grid">{children}</div>
    </section>
  );
}
