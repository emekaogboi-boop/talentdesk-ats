import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { BodyError, type FieldErrors } from "./validation";
import { StoreError } from "./store";
import type { ApiError } from "./types";

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: FieldErrors,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export function ok<T>(body: T, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(body, { status, headers: { ...BASE_HEADERS, ...headers } });
}

export function fail(error: HttpError) {
  const body: ApiError = { error: error.message };
  if (error.fields) body.fields = error.fields;
  return NextResponse.json(body, { status: error.status, headers: { ...BASE_HEADERS, ...error.headers } });
}

export function validationError(fields: FieldErrors): HttpError {
  return new HttpError(422, "Validation failed", fields);
}

// Wraps a handler so every failure becomes a clean JSON error. Anything
// unexpected is logged on the server and shown to the client as a plain 500,
// so database messages and stack traces never leave the process.
export function route<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      // Lets Next's own control-flow errors (such as the prerender bail-out) pass through.
      unstable_rethrow(error);
      if (error instanceof HttpError) return fail(error);
      if (error instanceof BodyError) return fail(new HttpError(error.status, error.message));
      if (error instanceof StoreError) {
        const status = error.code === "conflict" ? 409 : 422;
        return fail(new HttpError(status, error.message));
      }
      console.error("[talentdesk] unhandled API error:", error);
      return fail(new HttpError(500, "Something went wrong"));
    }
  };
}
