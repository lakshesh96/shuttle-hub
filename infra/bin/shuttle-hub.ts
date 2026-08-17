#!/usr/bin/env node
import { App, Tags } from "aws-cdk-lib";
import { OpsStack } from "../lib/ops-stack";

const app = new App();

/**
 * Every resource carries this tag.
 *
 * This account is shared with at least one other project, so "what does
 * shuttle-hub cost" is not the same question as "what does the account cost".
 * Tagging from the first resource means the answer is available later without
 * a retrospective tagging exercise. See the note on the budget's cost filter
 * in ops-stack.ts.
 */
Tags.of(app).add("project", "shuttle-hub");

/**
 * Region is pinned. Constitution Principle II names ap-southeast-2, and a
 * stack that silently follows an ambient AWS_REGION is how resources end up
 * scattered across regions and quietly billed.
 */
const account = process.env["CDK_DEFAULT_ACCOUNT"];
if (!account) {
  throw new Error(
    "No AWS account resolved. Run with a configured profile, e.g. AWS_PROFILE=lakshesh-personal-shuttle-hub",
  );
}

const env = { account, region: "ap-southeast-2" };

/**
 * Alert email is supplied at deploy time, not committed:
 *   cdk deploy -c alertEmail=you@example.com
 */
const alertEmail = app.node.tryGetContext("alertEmail") as string | undefined;
if (!alertEmail) {
  throw new Error(
    "alertEmail is required. Deploy with: cdk deploy -c alertEmail=you@example.com",
  );
}

/**
 * The constitutional ceiling is 20 AUD/month (Principle II). This account
 * bills in USD, and AWS Budgets rejects any unit other than the account's
 * billing currency — so the ceiling has to be converted.
 *
 * The conversion deliberately uses a pessimistic floor rate rather than
 * today's spot rate. If the AUD strengthens, a budget set at spot would sit
 * *above* 20 AUD and the alarm would fire only after the ceiling had already
 * been breached. Rounding down means the alarm fires early in every plausible
 * FX scenario, which is the failure direction we want:
 *
 *   rate 0.60  ->  12 USD = 20.00 AUD  (exactly at the ceiling)
 *   rate 0.65  ->  12 USD = 18.46 AUD  (alarms early)
 *   rate 0.70  ->  12 USD = 17.14 AUD  (alarms earlier)
 *
 * Revisit if the AUD/USD rate moves durably below 0.60.
 */
const CONSTITUTIONAL_CEILING_AUD = 20;
const PESSIMISTIC_USD_PER_AUD = 0.6;

const currency = (app.node.tryGetContext("currency") as string | undefined) ?? "USD";
const monthlyCeiling = Number(
  app.node.tryGetContext("monthlyCeiling") ??
    Math.floor(CONSTITUTIONAL_CEILING_AUD * PESSIMISTIC_USD_PER_AUD),
);

new OpsStack(app, "ShuttleHubOps", {
  env,
  alertEmail,
  currency,
  monthlyCeiling,
  description:
    "Cost guardrails. Deployed before any billable resource, per constitution Principle II.",
});
