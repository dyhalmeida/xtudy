import { CAREER_LEVELS } from "@/lib/career-levels";

export const LEVEL_REACHED_PARAM = "nivel";

const LEVEL_POSITION = /^\d{1,2}$/;

/**
 * Names the level a Lesson Completion just reached. The query parameter holds
 * the level's position; it is shown only for a level the Learner's Total XP
 * reaches, so a hand-written address cannot announce a level they lack.
 */
export function LevelReachedBanner({
  param,
  totalXp,
}: {
  param: string | string[] | undefined;
  totalXp: number;
}) {
  const level = reachedLevel(param, totalXp);
  return (
    <div role="status">
      {level ? (
        <p className="rounded-xl border bg-card p-4 text-sm">
          Novo nível alcançado: <strong>{level.name}</strong>. Parabéns!
        </p>
      ) : null}
    </div>
  );
}

function reachedLevel(param: string | string[] | undefined, totalXp: number) {
  const text = Array.isArray(param) ? param[0] : param;
  if (!text || !LEVEL_POSITION.test(text)) return null;
  const level = CAREER_LEVELS[Number(text)];
  if (!level || level.minXp === 0) return null;
  return level.minXp <= totalXp ? level : null;
}
