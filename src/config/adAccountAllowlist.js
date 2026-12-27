// Only these Facebook ad accounts are ever stored or synced — every other
// ad account reachable through a connected Facebook user's token is
// ignored, even though the token technically has access to them
// (agency-style tokens often do, across many unrelated clients).
export const ALLOWED_AD_ACCOUNT_IDS = [
  "1128375802926771",
  "4358238157779529",
  "1066458388955647",
  "1645552877247127",
  "1380625377174484",
];
