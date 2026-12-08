import { describe, it, expect } from "vitest";
import { ACCEPTED_TOKENS, STABLECOIN_ADDRESSES_LOWER } from "../tokens";

/** Native CELO (ERC-20 view). Not a payment token since the Founder Badge
 *  CELO route was retired (2026-12-08); kept here only as a negative guard. */
const CELO_ADDRESS_LOWER = "0x471ece3750da237f93b8e339c536989b8978a438";

describe("STABLECOIN_ADDRESSES_LOWER", () => {
  it("contains every accepted stablecoin in lowercase form", () => {
    expect(STABLECOIN_ADDRESSES_LOWER).toHaveLength(ACCEPTED_TOKENS.length);
    for (const stable of ACCEPTED_TOKENS) {
      expect(STABLECOIN_ADDRESSES_LOWER).toContain(stable.address.toLowerCase());
    }
  });

  it("does NOT contain CELO (coach verify-purchase accepts stablecoins only)", () => {
    expect(STABLECOIN_ADDRESSES_LOWER).not.toContain(CELO_ADDRESS_LOWER);
  });
});
