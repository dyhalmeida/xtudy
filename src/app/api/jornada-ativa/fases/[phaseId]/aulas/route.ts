import { toJourneyModules } from "@/app/(private)/_components/journey-phases";
import { getSignedIn } from "@/server/auth/session";

// Each answer is one Learner's own progress at that moment.
const PRIVATE = { "cache-control": "private, no-store" };

/**
 * One Phase of the signed-in Learner's Active Journey, with its Modules'
 * Lessons, for the home page to show when the Learner opens a Phase that is
 * not the current one. A Phase outside their Active Journey answers 404.
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/jornada-ativa/fases/[phaseId]/aulas">,
): Promise<Response> {
  const [{ phaseId }, signedIn] = await Promise.all([
    context.params,
    getSignedIn(),
  ]);
  // The proxy already sent visitors without a session cookie to sign in.
  if (!signedIn) return new Response(null, { status: 401, headers: PRIVATE });

  const { learner, application } = signedIn;
  const modules = await application.readPhaseLessons(learner, new Date(), {
    phaseId,
  });
  if (!modules) return new Response(null, { status: 404, headers: PRIVATE });

  return Response.json(
    { modules: toJourneyModules(modules) },
    { headers: PRIVATE },
  );
}
