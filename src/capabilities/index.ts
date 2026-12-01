export type { Capability, CapabilityId, CapabilitySet, TableCapability, TableCapabilityId } from "./types";
export { bleProfilesOf, firmwareFactsOf, resolveCapabilities } from "./resolve";
export type { FactSource, FirmwareFacts } from "./resolve";
export { OFFERS, offer, type BoardOfferFacts, type OfferContext, type OfferId, type OfferMissing, type Offered } from "./offer";
