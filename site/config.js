/* Quant Command Center — runtime configuration.
 *
 * LOCAL / DEMO MODE: dataRepo === ""  -> loads ./data/snapshot.json (no sign-in).
 * GITHUB MODE:       dataRepo = "OWNER/quant-tracker-data" (private repo with data/snapshot.json)
 *                    -> requires GitHub sign-in with a fine-grained token (Contents: Read) limited to dataRepo.
 *                    allowedUsers = [] means any GitHub user whose token can read dataRepo.
 * The public site repo contains only code (this file, HTML/CSS/JS, workflows).
 */
window.QC_CONFIG = {
  dataRepo: "",
  publicRepo: "",
  allowedUsers: [],
  dataBranch: "main",
  dataPath: "data/snapshot.json",
  tokenUrl: "https://github.com/settings/personal-access-tokens/new",
  tokenName: "quant-tracker-dashboard",
  refreshSeconds: 60,
  pagesUrl: "",
  demoSnapshot: "./data/snapshot.json",
  localSnapshotUrl: "./data/snapshot.json"
};
