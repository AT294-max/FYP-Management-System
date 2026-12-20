
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

    if (!apiBaseUrl) {
      return NextResponse.json(
        { ok: false, error: "Backend API URL is not configured" },
        { status: 503 }
      );
    }

    const response = await fetch(
      `${apiBaseUrl}/api/health/database`,
      { cache: "no-store" }
    );

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Backend health check failed" },
      { status: 503 }
    );
  }
}
