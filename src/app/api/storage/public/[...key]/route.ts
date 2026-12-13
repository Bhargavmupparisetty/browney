import { NextResponse } from "next/server";
import { readPublicAssetObject } from "@/lib/storage/r2";

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  const { key } = await context.params;
  const objectKey = Array.isArray(key) ? key.join("/") : "";

  const obj = await readPublicAssetObject(objectKey);
  if (!obj) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  const buffer = Buffer.from(obj.body);
  const totalLength = buffer.byteLength;
  const baseHeaders: Record<string, string> = {
    "Content-Type": obj.contentType,
    "Cache-Control": obj.cacheControl,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
  };

  const rangeHeader = request.headers.get("range");
  if (rangeHeader && rangeHeader.startsWith("bytes=")) {
    const [rawStart, rawEnd] = rangeHeader.slice(6).split("-").map((s) => s.trim());
    let start = rawStart ? Number.parseInt(rawStart, 10) : 0;
    let end = rawEnd ? Number.parseInt(rawEnd, 10) : totalLength - 1;

    if (!rawStart && rawEnd) {
      // Suffix range: bytes=-N (last N bytes)
      const suffixLen = Number.parseInt(rawEnd, 10);
      start = Math.max(0, totalLength - suffixLen);
      end = totalLength - 1;
    }

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start < 0 ||
      end < start ||
      start >= totalLength
    ) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${totalLength}`,
        },
      });
    }

    end = Math.min(end, totalLength - 1);
    const chunk = buffer.subarray(start, end + 1);

    return new NextResponse(chunk, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${totalLength}`,
        "Content-Length": String(chunk.byteLength),
      },
    });
  }

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(totalLength),
    },
  });
}
