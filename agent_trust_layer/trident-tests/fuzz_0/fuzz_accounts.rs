use trident_fuzz::fuzzing::*;

/// Storage for all account addresses used in fuzz testing.
///
/// This struct serves as a centralized repository for account addresses,
/// enabling their reuse across different instruction flows and test scenarios.
///
/// Docs: https://ackee.xyz/trident/docs/latest/trident-api-macro/trident-types/fuzz-accounts/
#[derive(Default)]
pub struct AccountAddresses {
    pub agent_authority: AddressStorage,

    pub compartment: AddressStorage,

    pub policy: AddressStorage,

    pub reputation: AddressStorage,

    pub compartment_ata: AddressStorage,

    pub destination_ata: AddressStorage,

    pub mint: AddressStorage,

    pub token_program: AddressStorage,

    pub rent_destination: AddressStorage,

    pub human_cosigner: AddressStorage,

    pub pending: AddressStorage,

    pub org_authority: AddressStorage,

    pub treasury: AddressStorage,

    pub treasury_ata: AddressStorage,

    pub associated_token_program: AddressStorage,

    pub system_program: AddressStorage,

    pub depositor: AddressStorage,

    pub depositor_ata: AddressStorage,

    pub payer: AddressStorage,
}
