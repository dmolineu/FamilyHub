import { useGameSummary } from "@/api";
import type { SportsGame } from "@/lib/types";

/**
 * A live game's details for its team's view on the Sports page: the box-score line,
 * the situation and the game's leaders, where the source has them (MLB's does). Moved
 * here from the header chip's panel when the overlay replaced the chip (2026-12-13).
 * Read only while shown, at most once a minute.
 */
export function LiveGameDetails({ game }: { game: SportsGame }) {
  const summary = useGameSummary(game.id).data;
  if (!summary) return null;
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      {summary.lines.length > 0 && (
        <table className="w-full max-w-sm text-sm">
          <thead>
            <tr className="text-muted-foreground">
              <th className="text-left font-medium" />
              {summary.lines[0].stats.map((stat) => (
                <th key={stat.label} className="w-10 text-right font-medium">
                  {stat.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summary.lines.map((line) => (
              <tr key={line.abbreviation}>
                <td className="font-medium">{line.abbreviation}</td>
                {line.stats.map((stat) => (
                  <td key={stat.label} className="text-right tabular-nums">
                    {stat.value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {summary.situation.length > 0 && (
        <ul className="space-y-0.5 text-sm">
          {summary.situation.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {summary.leaders.length > 0 && (
        <ul className="space-y-1 text-sm">
          {summary.leaders.map((leader) => (
            <li key={`${leader.label}-${leader.name}`}>
              <span className="text-muted-foreground">{leader.label}: </span>
              <span className="font-medium">{leader.name}</span> {leader.line}
            </li>
          ))}
        </ul>
      )}
      {game.broadcasts.length > 0 && (
        <p className="text-xs text-muted-foreground">
          On {game.broadcasts.join(", ")}
        </p>
      )}
    </div>
  );
}
