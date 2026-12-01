import { useEffect, useRef } from "react";

/**
 * Hands a game's score to the player: once when a round ends (`over` turns true), and,
 * if the game closes while a round is still on (time up, Change game, Stop), the score
 * so far, so a long Slide & Merge game counts even without a game over. A zero is never
 * sent. Another round after "Again" reports again.
 */
export function useReportScore(
  onScore: ((score: number) => void) | undefined,
  score: number,
  over: boolean,
): void {
  const latest = useRef({ onScore, score, over });
  useEffect(() => {
    latest.current = { onScore, score, over };
  });

  useEffect(() => {
    if (over && score > 0) latest.current.onScore?.(score);
  }, [over, score]);

  useEffect(
    () => () => {
      const { onScore: report, score: final, over: ended } = latest.current;
      if (!ended && final > 0) report?.(final);
    },
    [],
  );
}
