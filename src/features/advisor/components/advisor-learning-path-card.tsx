import { AppLink } from "@/components/ui/app-link";
import { routes } from "@/config/routes";
import { formatPrice } from "@/lib/format";
import { trackAdvisor } from "@/lib/observability/behavior";

import { advisorCopy } from "../content/copy";
import { closeAdvisorOnSmallScreen, useAdvisorStore } from "../model/store";
import type { AdvisorLearningPath } from "../model/types";

/**
 * The learning path the planner built from this chat. The student opens their learning-path page (the
 * backend's `url` is always that page) to
 * review and accept it; the personal discount is created on accept.
 */
export function AdvisorLearningPathCard({ path }: { path: AdvisorLearningPath }) {
  const title =
    path.status === "proposed"
      ? advisorCopy.pathReadyTitle
      : path.status === "question"
        ? advisorCopy.pathQuestionTitle
        : path.status === "building"
          ? advisorCopy.pathBuildingTitle
          : path.status === "sign_in"
            ? advisorCopy.pathSignInTitle
            : advisorCopy.pathInProgressTitle;
  const body = path.status === "building" ? advisorCopy.pathBuildingBody : path.status === "sign_in" ? advisorCopy.pathSignInBody : null;
  // A guest signs in first, then lands on their learning-path page.
  const href = path.status === "sign_in" ? routes.loginThen(routes.studentLearningPath()) : routes.studentLearningPath();
  const action =
    path.status === "proposed"
      ? advisorCopy.pathOpen
      : path.status === "building"
        ? advisorCopy.pathBuildingOpen
        : path.status === "sign_in"
          ? advisorCopy.pathSignIn
          : advisorCopy.pathContinue;
  const offer = path.total_offer == null ? null : formatPrice(path.total_offer, path.currency_code ?? null);
  const list = path.total_list == null || path.total_list === path.total_offer ? null : formatPrice(path.total_list, path.currency_code ?? null);
  const details = [
    path.phases ? advisorCopy.pathPhases(path.phases) : null,
    path.discount_percent ? advisorCopy.pathDiscount(Math.round(path.discount_percent)) : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-2 rounded-panel border border-accent/30 bg-accent/5 p-3 text-fg">
      <p className="m-0 text-sm font-semibold">{title}</p>
      {path.title ? <p className="m-0 text-sm">{path.title}</p> : null}
      {path.status === "question" && path.question ? <p className="m-0 text-sm text-fg-muted">{path.question}</p> : null}
      {body ? <p className="m-0 text-sm text-fg-muted">{body}</p> : null}
      {details.length ? <p className="m-0 text-xs text-fg-muted">{details.join(" · ")}</p> : null}
      {offer ? (
        <p className="m-0 text-sm font-semibold">
          {offer}
          {list ? <span className="ms-2 text-xs font-normal text-fg-muted line-through">{list}</span> : null}
        </p>
      ) : null}
      <AppLink
        href={href}
        onClick={() => {
          trackAdvisor("ai_recommendation_clicked", { kind: "learning_path", status: path.status, path_id: path.path_id ?? null, conversation_id: useAdvisorStore.getState().conversationId });
          closeAdvisorOnSmallScreen();
        }}
        className="ma-btn ma-btn--primary ma-btn--sm w-fit no-underline"
      >
        {action}
      </AppLink>
    </div>
  );
}
