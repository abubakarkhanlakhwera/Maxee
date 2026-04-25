import "server-only";

import { timingSafeEqual } from "node:crypto";

import { getAdminAccessCode } from "@/lib/admin-config";

export function isAdminAccessValid(candidate: string): boolean {
  if (!candidate) {
    return false;
  }

  let expected: string;
  try {
    expected = getAdminAccessCode();
  } catch {
    return false;
  }

  const candidateBytes = Buffer.from(candidate);
  const expectedBytes = Buffer.from(expected);

  if (candidateBytes.length !== expectedBytes.length) {
    return false;
  }

  return timingSafeEqual(candidateBytes, expectedBytes);
}
