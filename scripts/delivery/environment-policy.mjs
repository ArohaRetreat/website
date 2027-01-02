export const repository = "ArohaRetreat/website";
export function deliveryTarget(ref) {
  const branch = { "refs/heads/main": "main", "refs/heads/preprod": "preprod" }[ref];
  if (!branch) throw Error("ENVIRONMENT_BRANCH_REQUIRED");
  const production = branch === "main";
  return Object.freeze({
    branch, environment: production ? "production" : "pre-prod",
    site: production ? "aroha-retreat" : "aroha-retreat-preprod",
    directory: production ? "dist" : "dist-preprod",
    origin: production ? "https://aroharetreat.com" : "https://aroha-retreat-preprod.web.app",
  });
}
export function assertPullRequest(head, base) {
  if (["main", "preprod"].includes(head) && ["main", "preprod"].includes(base))
    throw Error("DIRECT_ENVIRONMENT_MERGE_FORBIDDEN");
}
export function assertArtifact(target, release, revision, config) {
  if (!/^[a-f0-9]{40}$/.test(revision) || release.revision !== revision ||
      release.environment !== target.environment || release.emulators !== false ||
      config.hosting?.site !== target.site || config.hosting?.public !== target.directory)
    throw Error("ENVIRONMENT_ARTIFACT_MISMATCH");
}
export function branchChecks(checks, runs, branch, sha) {
  const suites = new Set();
  for (const name of ["Website application checks", "Foundation checks", "Environment branch policy"]) {
    const run = runs.filter(r => r.name === name && r.event === "push" && r.head_branch === branch && r.head_sha === sha)
      .sort((a,b) => b.id-a.id || b.run_attempt-a.run_attempt)[0];
    if (run) suites.add(run.check_suite_id);
  }
  return ["application", "website-integration", "foundation", "branch-policy"].map(name =>
    checks.filter(c => c.name === name && c.app.slug === "github-actions" && suites.has(c.check_suite.id))
      .sort((a,b) => b.id-a.id)[0]);
}

// Both publication and independent live verification use the same API contract.
export function compatibleBookingApi(websiteVersion, apiVersion) {
  const website=/^0\.(\d+)\.(\d+)$/.exec(websiteVersion || "");
  if(!website) return false;
  const minor=Number(website[1])>=24 ? 9 : Number(website[1])>=22 ? 8 : 7;
  const api=/^0\.(\d+)\.(\d+)$/.exec(apiVersion || "");
  const requiredPatch = Number(website[1])>=24 ? 0 : (Number(website[1])===23 && Number(website[2])>=2) ? 3
    : Number(website[1])===23 && Number(website[2])>=1 ? 2 : Number(website[1])>=23 ? 1 : 0;
  if(Number(website[1])===34)return !!api&&Number(api[1])===19&&(Number(website[2])<10||Number(api[2])>=6);
  if(Number(website[1])===33)return !!api&&[18,19].includes(Number(api[1]));
  if(Number(website[1])===32)return !!api&&[17,18].includes(Number(api[1]));
  if(Number(website[1])===31)return !!api&&Number(api[1])===16&&(Number(website[2])<2||Number(api[2])>=2);
  if(Number(website[1])===30)return !!api&&[15,16].includes(Number(api[1]));
  if(Number(website[1])===29)return !!api&&[14,15].includes(Number(api[1]));
  if([35,36].includes(Number(website[1])))return !!api&&Number(api[1])===19&&Number(api[2])>=6;
  if(Number(website[1])>36)return false;
  if([27,28].includes(Number(website[1])))return !!api&&Number(api[1])===13;
  if(Number(website[1])===26)return !!api&&[12,13].includes(Number(api[1]));
  // External API 0.10/0.11/0.12 retain the existing booking wire contract.
  const apiMinor = api && Number(api[1]);
  const compatibleMinor = apiMinor === minor ||
    (Number(website[1]) >= 22 && [10, 11, 12].includes(apiMinor));
  return !!api && compatibleMinor && (apiMinor !== minor || Number(api[2]) >= requiredPatch);
}
