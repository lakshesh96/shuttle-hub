import { Stack, type StackProps } from "aws-cdk-lib";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";
import type { Construct } from "constructs";

export interface OpsStackProps extends StackProps {
  /** Where budget alarms are sent. Passed at deploy time, never committed. */
  readonly alertEmail: string;
  /**
   * The ceiling, expressed in the account's billing currency. Principle II
   * fixes it at 20 AUD; see bin/shuttle-hub.ts for the conversion and why it
   * rounds down.
   */
  readonly monthlyCeiling: number;
  /** Billing currency of the account. Must match, or AWS rejects the budget. */
  readonly currency: string;
}

/**
 * Cost guardrails.
 *
 * Constitution Principle II: "An AWS Budget with an alarm at the ceiling below
 * MUST exist before the first deploy. Ceiling: 20 AUD/month."
 *
 * The account bills in USD and AWS Budgets accepts only the billing currency,
 * so the ceiling is converted at a pessimistic rate. See bin/shuttle-hub.ts.
 *
 * This stack is deployed first, alone, before any billable resource exists.
 * That ordering is the point — a budget created after the infrastructure it is
 * meant to guard has already had its chance to fail.
 */
export class OpsStack extends Stack {
  constructor(scope: Construct, id: string, props: OpsStackProps) {
    super(scope, id, props);

    const { alertEmail, monthlyCeiling, currency } = props;

    const subscribers = [
      {
        subscriptionType: "EMAIL",
        address: alertEmail,
      },
    ];

    new CfnBudget(this, "MonthlyCeiling", {
      budget: {
        budgetName: "shuttle-hub-monthly-ceiling",
        budgetType: "COST",
        timeUnit: "MONTHLY",
        budgetLimit: {
          amount: monthlyCeiling,
          unit: currency,
        },
        /**
         * Deliberately unfiltered: this tracks TOTAL account spend, not just
         * shuttle-hub's.
         *
         * The account is shared with another project, so an unfiltered budget
         * over-counts — shuttle-hub gets blamed for spend it did not cause.
         * That is the safe direction to be wrong in: the alarm fires early
         * rather than never.
         *
         * The precise version is a `TagKeyValue` filter on `project$shuttle-hub`,
         * which cannot be enabled yet. Cost allocation tags must first be
         * activated at the account level and then take up to 24 hours to
         * populate; a filter switched on before that matches nothing, and a
         * budget that matches nothing is a budget that never alarms. Activate
         * with:
         *
         *   aws ce update-cost-allocation-tags-status \
         *     --cost-allocation-tags-status TagKey=project,Status=Active
         *
         * then switch this to a tag filter once cost data appears.
         */
        costFilters: {},
        costTypes: {
          includeTax: true,
          includeSubscription: true,
          includeRefund: false,
          includeCredit: false,
          includeUpfront: true,
          includeRecurring: true,
          includeOtherSubscription: true,
          includeSupport: true,
          includeDiscount: true,
          useAmortized: false,
          useBlended: false,
        },
      },
      notificationsWithSubscribers: [
        {
          // Early warning while there is still time to act.
          notification: {
            notificationType: "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold: 50,
            thresholdType: "PERCENTAGE",
          },
          subscribers,
        },
        {
          // The project is meant to idle near zero. 80% of the ceiling means
          // something is structurally wrong, not that usage grew.
          notification: {
            notificationType: "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold: 80,
            thresholdType: "PERCENTAGE",
          },
          subscribers,
        },
        {
          notification: {
            notificationType: "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold: 100,
            thresholdType: "PERCENTAGE",
          },
          subscribers,
        },
        {
          // Forecast catches a runaway on day three rather than day thirty.
          notification: {
            notificationType: "FORECASTED",
            comparisonOperator: "GREATER_THAN",
            threshold: 100,
            thresholdType: "PERCENTAGE",
          },
          subscribers,
        },
      ],
    });
  }
}
