import { NextResponse } from "next/server";
import { capabilities } from "@/config/env";
import { pingRedisHealth } from "@/lib/cache/upstash";
import { getAdminDb } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  let firestoreHealthy = false;
  const firestoreConfigured = capabilities.hasFirebaseAdmin();

  if (firestoreConfigured) {
    try {
      const db = getAdminDb();
      await db.collection("_health").doc("ping").get();
      firestoreHealthy = true;
    } catch {
      firestoreHealthy = false;
    }
  }

  const redisStatus = await pingRedisHealth();

  return NextResponse.json(
    {
      ok: true,
      service: "gloombook-v1",
      timestamp: new Date().toISOString(),
      subsystems: {
        firebaseFirestore: {
          configured: firestoreConfigured,
          healthy: firestoreHealthy,
        },
        upstashRedis: {
          configured: redisStatus.configured,
          healthy: redisStatus.healthy,
          latencyMs: redisStatus.latencyMs ?? null,
          fallbackMode: !redisStatus.healthy ? "direct-firestore + memory-ratelimit" : "none",
        },
        cloudflareR2: {
          configured: capabilities.hasR2(),
        },
        telegramBot: {
          configured: capabilities.hasTelegram(),
        },
        brevoEmail: {
          configured: capabilities.hasBrevo(),
        },
        resendEmail: {
          configured: capabilities.hasResend(),
        },
      },
    },
    { status: 200 }
  );
}
