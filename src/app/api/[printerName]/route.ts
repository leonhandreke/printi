import { NextRequest, NextResponse } from "next/server";
import { setupDatabase, insertMessage } from "@/lib/db";
import { MAX_UPLOAD_SIZE, TOO_LARGE_MESSAGE, uploadErrorPage } from "@/lib/upload";

export const runtime = "nodejs";

class UploadError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function readImages(req: NextRequest): Promise<Buffer[]> {
  const contentType = req.headers.get("content-type") ?? "";
  const images: Buffer[] = [];

  try {
    if (contentType.includes("application/json")) {
      const body = await req.json();
      for (const image of body.images ?? []) {
        images.push(Buffer.from(image, "base64"));
      }
    } else if (contentType.includes("multipart/form-data")) {
      for (const value of (await req.formData()).values()) {
        if (value instanceof File) {
          images.push(Buffer.from(await value.arrayBuffer()));
        }
      }
    } else {
      throw new UploadError(415, "Unsupported upload format.");
    }
  } catch (err) {
    if (err instanceof UploadError) throw err;
    console.warn("[upload] Malformed upload:", err);
    throw new UploadError(400, "The upload could not be read.");
  }

  if (images.some((image) => image.length > MAX_UPLOAD_SIZE)) {
    throw new UploadError(413, TOO_LARGE_MESSAGE);
  }
  if (!images.some((image) => image.length > 0)) {
    throw new UploadError(400, "The upload did not contain an image.");
  }
  return images.filter((image) => image.length > 0);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ printerName: string }> }
) {
  const { printerName: rawPrinterName } = await params;
  const printerName = rawPrinterName.toLowerCase();

  try {
    const images = await readImages(req);
    await setupDatabase();
    for (const image of images) {
      await insertMessage(printerName, image);
    }
  } catch (err) {
    if (err instanceof UploadError) {
      return uploadErrorPage(err.status, err.message);
    }
    console.error("[upload] Error queueing upload:", err);
    return uploadErrorPage(500, "Something went wrong, please try again.");
  }

  return new NextResponse(
    "<html><body><h1>Printi is printing!</h1><script>setTimeout(() => { window.close() }, 2000)</script></body></html>",
    {
      status: 200,
      headers: { "Content-Type": "text/html" },
    }
  );
}
