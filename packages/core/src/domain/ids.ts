import { INVITE_CODE_LENGTH } from "@wepaid/core/domain/constants";

/** No 0/O/1/I so codes survive being read aloud across a room. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateInviteCode(length = INVITE_CODE_LENGTH) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}
