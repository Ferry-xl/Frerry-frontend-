import { setupServer } from "msw/node";
import { createHandlers } from "@/mocks/handlers";

/** Same handlers as the mock server, mounted on the /api proxy path. */
export const server = setupServer(...createHandlers({ base: "*/api", strict: false }));
