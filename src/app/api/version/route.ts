import { NextResponse } from "next/server";

// The live deployment's build id, so long-open tabs can tell they are behind (StaleBuildGuard).
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    { buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? "" },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
