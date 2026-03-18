import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json();

  // Expecting payload of the form:
  // {
  //   sheets: UploadedSheet[];
  //   meta: {
  //     sourceType: "file" | "google";
  //     originalName?: string;
  //     googleUrl?: string;
  //     uploadedAt: string;
  //   };
  // }
  //
  // This is the place to:
  // - Run the Python cleaning / analytics pipeline (cleaning.py, analytics_model.py)
  // - Persist cleaned / normalized results for the Analytics page to read
  //
  // For now, we simply echo back the payload so the front-end can
  // confirm the round-trip and proceed to the Analytics screen.

  return NextResponse.json(
    {
      ok: true,
      received: body,
    },
    { status: 200 }
  );
}

