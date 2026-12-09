import { NextResponse, type NextRequest } from "next/server";

// Everything here is private, so only answer requests addressed to this machine.
// Checking Host also blocks DNS-rebinding attacks from web pages you visit.
const ALLOWED = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  if (!ALLOWED.has(host)) {
    return new NextResponse("Forbidden: this app only serves localhost.", { status: 403 });
  }
  return NextResponse.next();
}
