import { NextResponse } from "next/server";

// Next.js truncates request bodies at 10MB when a proxy is present
// (proxyClientMaxBodySize), so raising this requires raising that as well.
export const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // 10MB

export const TOO_LARGE_MESSAGE = "That image is too big, the limit is 10 MB.";

export function uploadErrorPage(status: number, message: string) {
  return new NextResponse(
    `<html><body><h1>Printi could not print this</h1><p>${message}</p></body></html>`,
    { status, headers: { "Content-Type": "text/html" } }
  );
}
