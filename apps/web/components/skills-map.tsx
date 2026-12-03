import React from "react";
import type { SkillMasteryEntry } from "@cyberlearn/lib/social/portfolio";
import { ProgressBar } from "./progress-bar";

interface SkillsMapProps {
  entries: readonly SkillMasteryEntry[];
}

/**
 * Domain mastery card grid shared between /profile and /u/[username].
 * Renders each catalogue domain with its mastery bar, tier label, completed
 * lessons/challenges counts, and finished paths.
 */
export function SkillsMap({ entries }: SkillsMapProps): React.JSX.Element {
  return (
    <div className="skills-map">
      {entries.map((entry) => {
        const toneStyle: React.CSSProperties & { "--skill-tone": string } = {
          "--skill-tone": entry.color,
        };
        return (
          <article key={entry.category} className="card skills-map__card" style={toneStyle}>
            <div className="skills-map__head">
              <span className="skills-map__kicker">{entry.label}</span>
              <span className="skills-map__tier">{entry.tier}</span>
            </div>
            <div className="skills-map__pct">
              <strong>{entry.percent} %</strong>
              <span>
                {entry.completedLessons}/{entry.totalLessons} leçons
                {entry.totalChallenges > 0
                  ? ` · ${String(entry.completedChallenges)}/${String(entry.totalChallenges)} défis`
                  : ""}
              </span>
            </div>
            <ProgressBar
              value={entry.percent}
              max={100}
              label={`Maîtrise ${entry.label} : ${String(entry.percent)} %`}
            />
            {entry.completedPaths.length > 0 ? (
              <ul className="skills-map__paths">
                {entry.completedPaths.slice(0, 3).map((title) => (
                  <li key={title}>✓ {title}</li>
                ))}
              </ul>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
