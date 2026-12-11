import { type Context } from "@actions/github/lib/context";
import { headParents, headSha } from "../utils/git";

/** The commit a pull request merges into, and its branch. */
export type Target = { branch: string; sha: string };

/**
 * On a pull request, the target branch commit to compare with. With GitHub's merge commit checked
 * out (actions/checkout's default ref), that is its first parent, so only the change differs.
 * Otherwise it is the base commit of the event payload.
 */
export const pullRequestTarget = async (
  context: Context,
  cwd?: string,
): Promise<Target | undefined> => {
  const pullRequest = context.payload.pull_request;
  if (!pullRequest) return undefined;

  const branch: string = pullRequest.base.ref;
  const parents = (await headSha(cwd)) === context.sha ? await headParents(cwd) : undefined;

  if (parents?.length === 2) return { branch, sha: parents[0] };

  return { branch, sha: pullRequest.base.sha };
};
