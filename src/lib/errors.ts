import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "@/lib/logger";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "SLUG_TAKEN"
  | "DUPLICATE_UTR"
  | "OUT_OF_STOCK"
  | "INVALID_STATE_TRANSITION"
  | "TOKEN_INVALID_OR_USED"
  | "STORAGE_NOT_CONFIGURED"
  | "DATABASE_NOT_CONFIGURED"
  | "TELEGRAM_NOT_CONFIGURED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(code: ErrorCode, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Standardized API error response formatter.
 * Converts AppError, ZodError, and unexpected errors into predictable JSON payloads
 * with explicit error codes for straightforward frontend & operational troubleshooting.
 */
export function toErrorResponse(err: unknown, contextModule: string) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      { status: err.status }
    );
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR" as ErrorCode,
          message: firstIssue?.message || "Invalid input payload",
          details: err.flatten().fieldErrors,
        },
      },
      { status: 422 }
    );
  }

  logger.error(contextModule, "Unhandled API exception", {
    message: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });

  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR" as ErrorCode,
        message: "Something went wrong while processing your request. Please try again.",
      },
    },
    { status: 500 }
  );
}
