import { useId } from "react";
import type { ReactNode } from "react";

import type { GolfCourse } from "../../lib/puzzles/golf/types";
import {
  GolfHoleSymbol,
  GolfSlopeRegionLegendSymbol,
  GolfSlopeSymbol,
  GolfTeeSymbol,
  GolfTerrainSwatch,
  GolfTreeSymbol,
} from "./golf-map";

interface GolfRulesProps {
  readonly course: Pick<
    GolfCourse,
    "generatorVersion" | "par" | "holeCount" | "seed" | "courseCode"
  >;
}

interface GolfLegendItemProps {
  readonly children: ReactNode;
  readonly description: string;
  readonly label: string;
}

export function GolfRules({ course }: GolfRulesProps) {
  const generatedId = useId();
  const baseId = buildRulesInstanceId(generatedId);
  const sharedRulesTitleId = `${baseId}-shared-title`;
  const diceRulesTitleId = `${baseId}-dice-title`;
  const speedRulesTitleId = `${baseId}-speed-title`;
  const holeLabel = course.holeCount === 1 ? "hole" : "holes";
  const usesSlopeRegions = course.generatorVersion === 2;

  return (
    <section
      aria-label="Golf rules and terrain legend"
      className="golf-print-page golf-rules-page"
      data-print-page="golf-rules"
    >
      <header className="golf-rules-page__heading">
        <p className="eyebrow">Classroom Cartography</p>
        <h2>How to play Golf</h2>
        <p>
          Par {course.par} · {course.holeCount} {holeLabel}
        </p>
        <dl className="golf-rules-page__identity">
          <div>
            <dt>Seed</dt>
            <dd>
              <code>{course.seed}</code>
            </dd>
          </div>
          <div>
            <dt>Course code</dt>
            <dd>
              <code>{course.courseCode}</code>
            </dd>
          </div>
        </dl>
      </header>

      <section
        aria-labelledby={sharedRulesTitleId}
        className="golf-rules-shared"
      >
        <h3 id={sharedRulesTitleId}>Rules for every stroke</h3>
        <ul>
          <li>
            The ball starts at the outlined tee marker and finishes at the filled
            hole marker.
          </li>
          <li>
            Move in one straight line: N, NE, E, SE, S, SW, W, or NW. Draw a
            line for every stroke, then circle every resolved landing point.
          </li>
          <li>
            A grid point belongs to whatever terrain is drawn over it. When a
            terrain edge runs through a point&rsquo;s dot, that point counts as
            inside the terrain.
          </li>
          <li>Water may be crossed, but it is not a legal landing point.</li>
          <li>
            Trees are not legal landing points. Cross a tree only when the
            stroke starts on fairway.
          </li>
          <li>
            The tee uses special tee rules, not modifiers from the terrain drawn
            beneath it.
          </li>
          <li>
            Landing exactly on the hole or exactly one space beyond it completes
            the hole. Farther overshoots do not.
          </li>
          {usesSlopeRegions ? (
            <>
              <li>
                Every tinted grid dot is active. A slope region&rsquo;s one arrow
                applies to every tinted dot in that region.
              </li>
              <li>
                Land on a tinted dot and roll one extra space in its
                region&rsquo;s arrow direction as part of the same stroke. If that
                forced landing is another tinted dot, follow its region&rsquo;s
                arrow, chaining at most 3 forced spaces.
              </li>
              <li>
                A forced roll stops on flat, untinted ground or sand. Entering
                the hole completes the hole. Generated slope paths never run
                off the board or enter water or trees.
              </li>
            </>
          ) : (
            <>
              <li>
                Land on a slope and roll one extra space in the caret direction
                as part of the same stroke.
              </li>
              <li>
                A forced roll off the board or onto water, a tree, or another
                slope makes the whole stroke illegal. It never chains through
                another slope.
              </li>
            </>
          )}
        </ul>
      </section>

      <div className="golf-rules-modes">
        <section
          aria-labelledby={diceRulesTitleId}
          className="golf-rules-mode golf-rules-mode--dice"
        >
          <h3 id={diceRulesTitleId}>Dice Golf</h3>
          <ul>
            <li>
              Before every stroke, roll one six-sided die (d6) for a normal hit
              or take the always-available one-space putt.
            </li>
            <li>
              For a normal hit, add 1 when starting on fairway and subtract 1
              when starting in sand. A roll of 1 from sand is a 0-space stroke
              and still counts.
            </li>
            <li>
              At the tee, you may reroll once, but the second result is
              mandatory.
            </li>
            <li>
              The course has 6 course-wide mulligans. Each mulligan rerolls a
              normal hit and replaces the previous result.
            </li>
          </ul>
        </section>

        <section
          aria-labelledby={speedRulesTitleId}
          className="golf-rules-mode golf-rules-mode--speed"
        >
          <h3 id={speedRulesTitleId}>Speed Golf</h3>
          <ul>
            <li>Driver: 6 spaces, fairway only.</li>
            <li>
              Iron: 3 spaces from tee, rough, or fairway; 2 spaces from sand.
            </li>
            <li>Putter: 1 space from any legal point.</li>
          </ul>
        </section>
      </div>

      <p className="golf-rules-page__answer-note">
        The answer key shows one shortest Speed Golf route. For Dice Golf, par
        is a benchmark, not a guaranteed score.
      </p>

      <dl className="golf-terrain-legend">
        <GolfLegendItem
          description="Start every hole here with the ball on the tee."
          label="Ball / tee"
        >
          <GolfTeeSymbol x={24} y={18} size={7} />
        </GolfLegendItem>
        <GolfLegendItem
          description="Reach this cup exactly or with the allowed one-space overshoot."
          label="Hole"
        >
          <GolfHoleSymbol x={24} y={18} size={7} />
        </GolfLegendItem>
        <GolfLegendItem
          description="Ordinary ground with no Dice distance modifier."
          label="Rough"
        >
          <GolfTerrainSwatch
            height={26}
            id={`${baseId}-rough`}
            terrain="rough"
            width={40}
            x={4}
            y={5}
          />
        </GolfLegendItem>
        <GolfLegendItem
          description="Adds one space to a Dice normal hit and enables the Speed driver."
          label="Fairway"
        >
          <GolfTerrainSwatch
            height={26}
            id={`${baseId}-fairway`}
            terrain="fairway"
            width={40}
            x={4}
            y={5}
          />
        </GolfLegendItem>
        <GolfLegendItem
          description={
            usesSlopeRegions
              ? "Every tinted dot is active; the one arrow applies to the full region."
              : "Forces one extra space in the caret direction."
          }
          label={usesSlopeRegions ? "Slope region" : "Slope"}
        >
          {usesSlopeRegions ? (
            <GolfSlopeRegionLegendSymbol
              direction="N"
              rotation={0}
              size={6}
              x={24}
              y={18}
            />
          ) : (
            <GolfSlopeSymbol
              direction="N"
              rotation={0}
              size={6}
              x={24}
              y={18}
            />
          )}
        </GolfLegendItem>
        <GolfLegendItem
          description="Subtracts one space from a Dice normal hit and shortens a Speed iron."
          label="Sand"
        >
          <GolfTerrainSwatch
            height={26}
            id={`${baseId}-sand`}
            terrain="sand"
            width={40}
            x={4}
            y={5}
          />
        </GolfLegendItem>
        <GolfLegendItem
          description="May be crossed, but never used as a landing point."
          label="Water"
        >
          <GolfTerrainSwatch
            height={26}
            id={`${baseId}-water`}
            terrain="water"
            width={40}
            x={4}
            y={5}
          />
        </GolfLegendItem>
        <GolfLegendItem
          description="Never a landing point; cross only from fairway."
          label="Tree"
        >
          <GolfTreeSymbol x={24} y={18} size={9} />
        </GolfLegendItem>
      </dl>
    </section>
  );
}

function GolfLegendItem({
  children,
  description,
  label,
}: GolfLegendItemProps) {
  return (
    <div className="golf-terrain-legend__item">
      <dt>
        <svg
          aria-hidden="true"
          className="golf-terrain-legend__symbol"
          focusable="false"
          viewBox="0 0 48 36"
        >
          {children}
        </svg>
        <span>{label}</span>
      </dt>
      <dd>{description}</dd>
    </div>
  );
}

function buildRulesInstanceId(generatedId: string): string {
  const sanitized = generatedId
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `golf-rules-${sanitized === "" ? "generated" : sanitized}`;
}
