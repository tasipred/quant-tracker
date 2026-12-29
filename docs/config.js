/* Quant Command Center — runtime configuration (deployed for tasipred).
 *
 * LOCAL / DEMO MODE: dataRepo === ""  -> loads ./data/snapshot.json (no sign-in).
 * GITHUB MODE:       dataRepo = "OWNER/quant-tracker-data" (private repo with data/snapshot.json)
 *                    -> requires GitHub sign-in with a fine-grained token (Contents: Read-only) limited to dataRepo.
 *                    allowedUsers = [] means any GitHub user whose token can read dataRepo.
 * The public site repo contains only code (this file, HTML/CSS/JS, workflows).
 */
window.QC_CONFIG = {
  dataRepo: "tasipred/quant-tracker-data",
  publicRepo: "tasipred/quant-tracker",
  allowedUsers: ["tasipred"],
  dataBranch: "main",
  dataPath: "data/snapshot.json",
  tokenUrl: "https://github.com/settings/personal-access-tokens/new?name=quant-tracker-dashboard&description=Read-only+dashboard+access+to+private+snapshot&target_name=tasipred&expires_in=90&contents=read",
  tokenName: "quant-tracker-dashboard",
  refreshSeconds: 60,
  pagesUrl: "https://tasipred.github.io/quant-tracker/",
  demoSnapshot: "./data/snapshot.json",
  localSnapshotUrl: "./data/snapshot.json"
};
