import { challengeRepository, classRepository } from "@cyberlearn/db";
import { DEFAULT_TOURNAMENT_POINTS } from "@cyberlearn/lib/challenges/tournament";
import type { ChallengeOption, ClassOption } from "./tournament-form";

/**
 * What a tournament can be made of, for the form: the live classes, by school,
 * and the challenges that take a flag, with what each is worth by default.
 */
export async function tournamentOptions(): Promise<{
  classes: ClassOption[];
  challenges: ChallengeOption[];
}> {
  const [classes, challenges] = await Promise.all([
    classRepository.findLiveOptions(),
    challengeRepository.findTournamentOptions(),
  ]);
  return {
    classes: classes.map((c) => ({
      id: c.id,
      name: c.name,
      school: c.promotion.establishment.name,
      promotion: c.promotion.name,
    })),
    challenges: challenges.map((c) => ({
      id: c.id,
      title: c.title,
      refCode: c.refCode,
      type: c.type,
      isActive: c.isActive,
      defaultPoints: DEFAULT_TOURNAMENT_POINTS[c.difficulty],
    })),
  };
}
