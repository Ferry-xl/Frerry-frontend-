import type { MockOptions } from "../http";
import { authHandlers } from "./auth";
import { budgetHandlers } from "./budget";
import { keyHandlers } from "./keys";
import { opsHandlers } from "./ops";
import { policyHandlers } from "./policy";
import { settingsHandlers } from "./settings";
import { teamHandlers } from "./team";
import { tenantHandlers } from "./tenant";
import { transactionHandlers } from "./transactions";
import { webhookHandlers } from "./webhooks";

export function createHandlers(opts: MockOptions) {
  return [
    ...authHandlers(opts),
    ...tenantHandlers(opts),
    ...keyHandlers(opts),
    ...budgetHandlers(opts),
    ...transactionHandlers(opts),
    ...policyHandlers(opts),
    ...webhookHandlers(opts),
    ...teamHandlers(opts),
    ...settingsHandlers(opts),
    ...opsHandlers(opts),
  ];
}
