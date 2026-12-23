/** A Career Level and the Total XP that reaches it. */
export interface ICareerLevel {
  name: string;
  /** The group the level belongs to, such as "Júnior" or "Liderança técnica". */
  track: string;
  minXp: number;
}

export type TCareerLevelProgress = {
  current: ICareerLevel;
  next: ICareerLevel | null;
  /** XP still missing for the next level, 0 at the last one. */
  xpToNext: number;
  /** Share of the way from the current level to the next, from 0 to 1. */
  ratio: number;
};
