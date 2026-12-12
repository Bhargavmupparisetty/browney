/**
 * Structured Logger with Module Scoping.
 * Every warning/degradation (e.g., Upstash fallback, Telegram timeout, Resend skip)
 * emits a clear `[MODULE]` tag and ISO timestamp for rapid root-cause diagnosis.
 */

type LogLevel = "INFO" | "WARN" | "ERROR";

function emit(level: LogLevel, moduleName: string, message: string, meta?: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    module: moduleName,
    msg: message,
    ...(meta ? { meta } : {}),
  };

  if (level === "ERROR") {
    console.error(JSON.stringify(entry));
  } else if (level === "WARN") {
    console.warn(JSON.stringify(entry));
  } else {
    console.info(JSON.stringify(entry));
  }
}

export const logger = {
  info: (moduleName: string, message: string, meta?: Record<string, unknown>) =>
    emit("INFO", moduleName, message, meta),
  warn: (moduleName: string, message: string, meta?: Record<string, unknown>) =>
    emit("WARN", moduleName, message, meta),
  error: (moduleName: string, message: string, meta?: Record<string, unknown>) =>
    emit("ERROR", moduleName, message, meta),
};
