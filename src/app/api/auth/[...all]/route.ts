import { connection } from "next/server";
import { getServices } from "@/server/services";

async function handle(request: Request): Promise<Response> {
  // Read the configuration per request, never at build time.
  await connection();
  const services = getServices();
  if (!services) return new Response(null, { status: 404 });

  return services.auth.handler(request);
}

export { handle as GET, handle as POST };
