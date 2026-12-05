/**
 * The assistant's action schema, shared with the search-assistant Edge
 * Function (supabase/functions/_shared/searchPlan.ts). Re-exported here so
 * app code imports it from one place.
 */
export {
  acceptPlan,
  actionSchema,
  assistantRequestSchema,
  CLARIFY_TOPICS,
  criteriaPatchSchema,
  criteriaSchema,
  MAX_RESULTS,
  planIssues,
  planSchema,
  type AssistantAction,
  type AssistantPlan,
  type AssistantRequest,
  type ClarifyTopic,
  type CriteriaPatch,
  type PlanContext,
  type PlanIssue,
  type ResultRef,
  type SearchCriteria,
} from '../../../supabase/functions/_shared/searchPlan';
