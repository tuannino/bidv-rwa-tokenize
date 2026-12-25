import 'server-only';

export const BUILD_INFO_FALLBACK = 'local';

const PROCESS_START_ISO = new Date().toISOString();

export type BuildInfoSource = 'env' | 'fallback';

export type BuildInfo = {
  commit: string;
  branch: string;
  buildTime: string;
  source: { commit: BuildInfoSource; branch: BuildInfoSource; buildTime: BuildInfoSource };
};

function readVar(value: string | undefined, fallback: string): [string, BuildInfoSource] {
  const trimmed = value?.trim();
  return trimmed ? [trimmed, 'env'] : [fallback, 'fallback'];
}

export function buildInfo(): BuildInfo {
  const [commit, commitSource] = readVar(process.env.BUILD_COMMIT_SHA, BUILD_INFO_FALLBACK);
  const [branch, branchSource] = readVar(process.env.BUILD_BRANCH, BUILD_INFO_FALLBACK);
  const [buildTime, buildTimeSource] = readVar(process.env.BUILD_TIME, PROCESS_START_ISO);

  return {
    commit,
    branch,
    buildTime,
    source: { commit: commitSource, branch: branchSource, buildTime: buildTimeSource },
  };
}
