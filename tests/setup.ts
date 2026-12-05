import { afterEach, beforeEach, vi } from "vitest";
import { resetRuntime } from "./harness";

beforeEach(() => {
  resetRuntime();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
