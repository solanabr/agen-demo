/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/agent_trust_layer.json`.
 */
export type AgentTrustLayer = {
  "address": "3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi",
  "metadata": {
    "name": "agentTrustLayer",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Non-custodial trust & control layer for agentic payments"
  },
  "instructions": [
    {
      "name": "agentSpend",
      "docs": [
        "Agent spends from its compartment within policy (blocks recorded, not reverted)."
      ],
      "discriminator": [
        23,
        170,
        137,
        159,
        219,
        53,
        9,
        61
      ],
      "accounts": [
        {
          "name": "agentAuthority",
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "reputation",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  112,
                  117,
                  116,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "compartmentAta",
          "writable": true
        },
        {
          "name": "destinationAta",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "compartment"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "agentSpendSponsored",
      "docs": [
        "Agent spend routed through a clipped campaign; earns a vault-paid rebate."
      ],
      "discriminator": [
        13,
        31,
        61,
        87,
        141,
        86,
        137,
        207
      ],
      "accounts": [
        {
          "name": "agentAuthority",
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "reputation",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  112,
                  117,
                  116,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "campaign.sponsorAuthority",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "campaign.campaignId",
                "account": "campaign"
              }
            ]
          }
        },
        {
          "name": "clip",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  108,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "campaign"
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "compartmentAta",
          "writable": true
        },
        {
          "name": "destinationAta",
          "writable": true
        },
        {
          "name": "campaignVault",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "compartment",
            "campaign"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "approveSpend",
      "docs": [
        "Human co-signer + agent approve and settle a pending spend."
      ],
      "discriminator": [
        248,
        201,
        151,
        15,
        28,
        162,
        112,
        90
      ],
      "accounts": [
        {
          "name": "rentDestination",
          "docs": [
            "Receives the pending account's rent on close."
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "humanCosigner",
          "signer": true
        },
        {
          "name": "agentAuthority",
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "reputation",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  112,
                  117,
                  116,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "pending",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  101,
                  110,
                  100,
                  105,
                  110,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              },
              {
                "kind": "account",
                "path": "pending.nonce",
                "account": "pendingSpend"
              }
            ]
          }
        },
        {
          "name": "compartmentAta",
          "writable": true
        },
        {
          "name": "destinationAta",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "compartment"
          ]
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "listing",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  115,
                  105,
                  103,
                  110,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "listing.authority",
                "account": "cosignerListing"
              }
            ]
          }
        },
        {
          "name": "cosignerFeeAta",
          "writable": true,
          "optional": true
        }
      ],
      "args": []
    },
    {
      "name": "clipCoupon",
      "docs": [
        "Org enrolls a compartment in a campaign (\"clips the coupon\")."
      ],
      "discriminator": [
        102,
        140,
        162,
        89,
        21,
        149,
        2,
        130
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "writable": true,
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "compartment.agentAuthority",
                "account": "agentCompartment"
              }
            ]
          }
        },
        {
          "name": "policy",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "campaign.sponsorAuthority",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "campaign.campaignId",
                "account": "campaign"
              }
            ]
          }
        },
        {
          "name": "clip",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  108,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "campaign"
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "closeCampaign",
      "docs": [
        "Drain the vault to the sponsor and mark the campaign CLOSED (terminal)."
      ],
      "discriminator": [
        65,
        49,
        110,
        7,
        63,
        238,
        206,
        77
      ],
      "accounts": [
        {
          "name": "sponsor",
          "writable": true,
          "signer": true
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "campaign.sponsorAuthority",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "campaign.campaignId",
                "account": "campaign"
              }
            ]
          }
        },
        {
          "name": "campaignVault",
          "writable": true
        },
        {
          "name": "sponsorAta",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "campaign"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": []
    },
    {
      "name": "closeCompartment",
      "docs": [
        "Sweep residual to treasury and close the compartment + policy (not reputation)."
      ],
      "discriminator": [
        33,
        14,
        239,
        199,
        134,
        64,
        131,
        20
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "writable": true,
          "signer": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "orgAuthority"
              }
            ]
          }
        },
        {
          "name": "agentAuthority"
        },
        {
          "name": "compartment",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "compartmentAta",
          "writable": true
        },
        {
          "name": "treasuryAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "mint",
          "relations": [
            "treasury"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": []
    },
    {
      "name": "createCampaign",
      "docs": [
        "Sponsor publishes a \"sponsored rule\": a rebate campaign over its destinations."
      ],
      "discriminator": [
        111,
        131,
        187,
        98,
        160,
        193,
        114,
        244
      ],
      "accounts": [
        {
          "name": "sponsor",
          "writable": true,
          "signer": true
        },
        {
          "name": "protocolConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  116,
                  111,
                  99,
                  111,
                  108
                ]
              }
            ]
          }
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "sponsor"
              },
              {
                "kind": "arg",
                "path": "campaignId"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "campaignVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "campaign"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "campaignId",
          "type": "u64"
        },
        {
          "name": "name",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "rebateBps",
          "type": "u16"
        },
        {
          "name": "maxRebatePerCompartment",
          "type": "u64"
        },
        {
          "name": "endTime",
          "type": "i64"
        },
        {
          "name": "sponsoredDestinations",
          "type": {
            "vec": "pubkey"
          }
        }
      ]
    },
    {
      "name": "createCompartment",
      "docs": [
        "Create an isolated per-agent compartment + policy, optionally funded."
      ],
      "discriminator": [
        47,
        231,
        205,
        32,
        18,
        50,
        58,
        79
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "writable": true,
          "signer": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "orgAuthority"
              }
            ]
          }
        },
        {
          "name": "agentAuthority"
        },
        {
          "name": "reputation",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  112,
                  117,
                  116,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "compartment",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "mint",
          "relations": [
            "treasury"
          ]
        },
        {
          "name": "treasuryAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "compartmentAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "compartment"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "compartmentPolicyArgs"
            }
          }
        },
        {
          "name": "initialFund",
          "type": "u64"
        }
      ]
    },
    {
      "name": "deposit",
      "docs": [
        "Fund the treasury (card->USDC ramp seam, or direct USDC deposit)."
      ],
      "discriminator": [
        242,
        35,
        198,
        137,
        82,
        225,
        242,
        182
      ],
      "accounts": [
        {
          "name": "depositor",
          "signer": true
        },
        {
          "name": "depositorAta",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "treasury.authority",
                "account": "treasury"
              }
            ]
          }
        },
        {
          "name": "treasuryAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "mint",
          "relations": [
            "treasury"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "fundCampaign",
      "docs": [
        "Fund a campaign's rebate vault (protocol fee skimmed here)."
      ],
      "discriminator": [
        109,
        57,
        56,
        239,
        99,
        111,
        221,
        121
      ],
      "accounts": [
        {
          "name": "funder",
          "signer": true
        },
        {
          "name": "funderAta",
          "writable": true
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "campaign.sponsorAuthority",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "campaign.campaignId",
                "account": "campaign"
              }
            ]
          }
        },
        {
          "name": "campaignVault",
          "writable": true
        },
        {
          "name": "protocolConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  116,
                  111,
                  99,
                  111,
                  108
                ]
              }
            ]
          }
        },
        {
          "name": "protocolFeeAta",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "campaign"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initializeProtocol",
      "docs": [
        "One-time protocol bootstrap (deployer-gated): fee config singleton."
      ],
      "discriminator": [
        188,
        233,
        252,
        106,
        134,
        146,
        202,
        91
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "protocolConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  116,
                  111,
                  99,
                  111,
                  108
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "feeBps",
          "type": "u16"
        },
        {
          "name": "feeDestination",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "initializeTreasury",
      "docs": [
        "Create the org treasury (the single custodial/fiat surface) and its ATA."
      ],
      "discriminator": [
        124,
        186,
        211,
        195,
        85,
        165,
        129,
        166
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "writable": true,
          "signer": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "orgAuthority"
              }
            ]
          }
        },
        {
          "name": "mint"
        },
        {
          "name": "treasuryAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "registerAgent",
      "docs": [
        "Create an agent's global, portable reputation record."
      ],
      "discriminator": [
        135,
        157,
        66,
        195,
        2,
        113,
        175,
        30
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "agentAuthority"
        },
        {
          "name": "reputation",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  101,
                  112,
                  117,
                  116,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "registerCosigner",
      "docs": [
        "List yourself in the public co-signer marketplace directory."
      ],
      "discriminator": [
        101,
        173,
        18,
        50,
        63,
        255,
        104,
        12
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "listing",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  115,
                  105,
                  103,
                  110,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "feePerApproval",
          "type": "u64"
        }
      ]
    },
    {
      "name": "requestHumanApproval",
      "docs": [
        "Stage an above-threshold spend awaiting human co-signature."
      ],
      "discriminator": [
        173,
        179,
        207,
        206,
        71,
        115,
        134,
        161
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "agentAuthority",
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "agentAuthority"
              }
            ]
          }
        },
        {
          "name": "policy",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "pending",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  101,
                  110,
                  100,
                  105,
                  110,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              },
              {
                "kind": "arg",
                "path": "nonce"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "destinationOwner",
          "type": "pubkey"
        },
        {
          "name": "nonce",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setCampaignStatus",
      "docs": [
        "Pause or resume a campaign (sponsor only)."
      ],
      "discriminator": [
        228,
        16,
        24,
        238,
        203,
        46,
        69,
        189
      ],
      "accounts": [
        {
          "name": "sponsor",
          "signer": true
        },
        {
          "name": "campaign",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "campaign.sponsorAuthority",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "campaign.campaignId",
                "account": "campaign"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "status",
          "type": "u8"
        }
      ]
    },
    {
      "name": "setPolicy",
      "docs": [
        "Update an existing compartment's policy (org only)."
      ],
      "discriminator": [
        40,
        133,
        12,
        157,
        235,
        202,
        2,
        132
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "compartment.agentAuthority",
                "account": "agentCompartment"
              }
            ]
          }
        },
        {
          "name": "policy",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "params",
          "type": {
            "defined": {
              "name": "updatePolicyArgs"
            }
          }
        }
      ]
    },
    {
      "name": "unclipCoupon",
      "docs": [
        "Org releases a clip after the campaign ended (rent reclaimed)."
      ],
      "discriminator": [
        140,
        26,
        224,
        95,
        185,
        2,
        142,
        39
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "writable": true,
          "signer": true
        },
        {
          "name": "compartment",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  109,
                  112,
                  97,
                  114,
                  116,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "compartment.treasury",
                "account": "agentCompartment"
              },
              {
                "kind": "account",
                "path": "compartment.agentAuthority",
                "account": "agentCompartment"
              }
            ]
          }
        },
        {
          "name": "policy",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  111,
                  108,
                  105,
                  99,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        },
        {
          "name": "campaign",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  97,
                  109,
                  112,
                  97,
                  105,
                  103,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "campaign.sponsorAuthority",
                "account": "campaign"
              },
              {
                "kind": "account",
                "path": "campaign.campaignId",
                "account": "campaign"
              }
            ]
          }
        },
        {
          "name": "clip",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  108,
                  105,
                  112
                ]
              },
              {
                "kind": "account",
                "path": "campaign"
              },
              {
                "kind": "account",
                "path": "compartment"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "updateCosignerListing",
      "docs": [
        "Update your co-signer listing (fee / active flag)."
      ],
      "discriminator": [
        201,
        174,
        174,
        232,
        2,
        211,
        0,
        25
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "listing"
          ]
        },
        {
          "name": "listing",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  115,
                  105,
                  103,
                  110,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "feePerApproval",
          "type": "u64"
        },
        {
          "name": "active",
          "type": "bool"
        }
      ]
    },
    {
      "name": "updateProtocolConfig",
      "docs": [
        "Update protocol fee config (admin only)."
      ],
      "discriminator": [
        197,
        97,
        123,
        54,
        221,
        168,
        11,
        135
      ],
      "accounts": [
        {
          "name": "admin",
          "signer": true
        },
        {
          "name": "protocolConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  114,
                  111,
                  116,
                  111,
                  99,
                  111,
                  108
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "feeBps",
          "type": "u16"
        },
        {
          "name": "feeDestination",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "withdrawTreasury",
      "docs": [
        "Non-custodial exit: org withdraws USDC from the treasury to its own wallet."
      ],
      "discriminator": [
        40,
        63,
        122,
        158,
        144,
        216,
        83,
        96
      ],
      "accounts": [
        {
          "name": "orgAuthority",
          "signer": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "orgAuthority"
              }
            ]
          }
        },
        {
          "name": "treasuryAta",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "treasury"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "mint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "destinationAta",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "treasury"
          ]
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "agentCompartment",
      "discriminator": [
        169,
        212,
        186,
        158,
        100,
        177,
        30,
        134
      ]
    },
    {
      "name": "campaign",
      "discriminator": [
        50,
        40,
        49,
        11,
        157,
        220,
        229,
        192
      ]
    },
    {
      "name": "cosignerListing",
      "discriminator": [
        87,
        72,
        251,
        99,
        138,
        57,
        132,
        141
      ]
    },
    {
      "name": "couponClip",
      "discriminator": [
        217,
        11,
        100,
        187,
        79,
        75,
        176,
        203
      ]
    },
    {
      "name": "pendingSpend",
      "discriminator": [
        193,
        205,
        85,
        66,
        25,
        3,
        67,
        134
      ]
    },
    {
      "name": "policy",
      "discriminator": [
        222,
        135,
        7,
        163,
        235,
        177,
        33,
        68
      ]
    },
    {
      "name": "protocolConfig",
      "discriminator": [
        207,
        91,
        250,
        28,
        152,
        179,
        215,
        209
      ]
    },
    {
      "name": "reputationRecord",
      "discriminator": [
        140,
        29,
        118,
        100,
        134,
        207,
        99,
        194
      ]
    },
    {
      "name": "treasury",
      "discriminator": [
        238,
        239,
        123,
        238,
        89,
        1,
        168,
        253
      ]
    }
  ],
  "events": [
    {
      "name": "auditEvent",
      "discriminator": [
        241,
        242,
        94,
        109,
        175,
        205,
        78,
        0
      ]
    },
    {
      "name": "campaignEvent",
      "discriminator": [
        3,
        129,
        58,
        227,
        125,
        23,
        168,
        136
      ]
    },
    {
      "name": "clipEvent",
      "discriminator": [
        42,
        16,
        82,
        27,
        55,
        145,
        102,
        157
      ]
    },
    {
      "name": "cosignEvent",
      "discriminator": [
        35,
        0,
        131,
        116,
        176,
        62,
        159,
        55
      ]
    },
    {
      "name": "rebateEvent",
      "discriminator": [
        66,
        221,
        148,
        82,
        180,
        110,
        207,
        40
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6001,
      "name": "invalidAmount",
      "msg": "Amount must be greater than zero"
    },
    {
      "code": 6002,
      "name": "selfTransfer",
      "msg": "Source and destination token accounts must differ"
    },
    {
      "code": 6003,
      "name": "aboveThresholdRequiresApproval",
      "msg": "Amount exceeds the approval threshold; use the human-approval flow"
    },
    {
      "code": 6004,
      "name": "belowApprovalThreshold",
      "msg": "Amount is at or below the approval threshold; use agent_spend directly"
    },
    {
      "code": 6005,
      "name": "approvalExpired",
      "msg": "Pending approval has expired"
    },
    {
      "code": 6006,
      "name": "allowlistTooLong",
      "msg": "Allowlist exceeds the maximum number of entries"
    },
    {
      "code": 6007,
      "name": "invalidPeriod",
      "msg": "Period duration must be greater than zero"
    },
    {
      "code": 6008,
      "name": "unauthorized",
      "msg": "Signer is not authorized for this action"
    },
    {
      "code": 6009,
      "name": "policyMismatch",
      "msg": "Policy does not belong to the provided compartment"
    },
    {
      "code": 6010,
      "name": "spendCapExceeded",
      "msg": "Spend would exceed the rolling period cap"
    },
    {
      "code": 6011,
      "name": "notAllowlisted",
      "msg": "Destination is not on the policy allowlist"
    },
    {
      "code": 6012,
      "name": "cosignerCannotBeAgent",
      "msg": "human_cosigner must be independent of the agent (co-sign would be a no-op)"
    },
    {
      "code": 6013,
      "name": "stalePending",
      "msg": "Pending spend predates the current compartment; stale approval rejected"
    },
    {
      "code": 6014,
      "name": "invalidBps",
      "msg": "Basis points must be between 1 and 10000"
    },
    {
      "code": 6015,
      "name": "campaignInactive",
      "msg": "Campaign is paused or closed"
    },
    {
      "code": 6016,
      "name": "campaignExpired",
      "msg": "Campaign end time has passed"
    },
    {
      "code": 6017,
      "name": "tooManySponsoredDestinations",
      "msg": "Sponsored destination list is empty or exceeds the maximum"
    },
    {
      "code": 6018,
      "name": "notSponsoredDestination",
      "msg": "Destination is not sponsored by this campaign; use agent_spend"
    },
    {
      "code": 6019,
      "name": "clipMismatch",
      "msg": "Coupon clip does not match this campaign/compartment"
    },
    {
      "code": 6020,
      "name": "listingMismatch",
      "msg": "Cosigner listing does not belong to the policy's human cosigner"
    }
  ],
  "types": [
    {
      "name": "agentCompartment",
      "docs": [
        "One per agent under a treasury. A funded sub-vault with an isolated ATA.",
        "Thin by design: live balance is the ATA `amount`, never shadowed here."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "treasury",
            "type": "pubkey"
          },
          {
            "name": "agentAuthority",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "totalFunded",
            "type": "u64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          }
        ]
      }
    },
    {
      "name": "auditEvent",
      "docs": [
        "Emitted on every agent spend attempt — settled or blocked. Off-chain",
        "dashboards/indexers consume this as the audit trail."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "blocked",
            "type": "bool"
          },
          {
            "name": "reason",
            "type": "u8"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "campaign",
      "docs": [
        "A \"sponsored rule\": a brand funds a USDC rebate pool tied to its payment",
        "destinations. Compartments that clip the coupon earn `rebate_bps` back on",
        "spends that settle to a sponsored destination. Vault = ATA(campaign, mint).",
        "CLOSED campaigns keep this account alive (vault drained) so clips can prove",
        "the campaign ended before releasing — prevents close→re-clip cap resets."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "sponsorAuthority",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "campaignId",
            "type": "u64"
          },
          {
            "name": "name",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "sponsoredDestinations",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "rebateBps",
            "type": "u16"
          },
          {
            "name": "maxRebatePerCompartment",
            "type": "u64"
          },
          {
            "name": "endTime",
            "type": "i64"
          },
          {
            "name": "status",
            "type": "u8"
          },
          {
            "name": "totalFunded",
            "type": "u64"
          },
          {
            "name": "totalRebated",
            "type": "u64"
          },
          {
            "name": "clipCount",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "campaignEvent",
      "docs": [
        "Campaign lifecycle changes (created/funded/paused/resumed/closed)."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaign",
            "type": "pubkey"
          },
          {
            "name": "sponsor",
            "type": "pubkey"
          },
          {
            "name": "action",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "clipEvent",
      "docs": [
        "A compartment enrolled in (or released from) a campaign."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaign",
            "type": "pubkey"
          },
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "org",
            "type": "pubkey"
          },
          {
            "name": "clipped",
            "type": "bool"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "compartmentPolicyArgs",
      "docs": [
        "Parameters for a compartment's initial policy. Grouped to keep the handler",
        "signature readable."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "spendCapPerPeriod",
            "type": "u64"
          },
          {
            "name": "periodDuration",
            "type": "i64"
          },
          {
            "name": "maxAmountPerTx",
            "type": "u64"
          },
          {
            "name": "approvalThreshold",
            "type": "u64"
          },
          {
            "name": "humanCosigner",
            "type": "pubkey"
          },
          {
            "name": "allowlist",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "allowlistEnabled",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "cosignEvent",
      "docs": [
        "A listed co-signer approved a spend (fee may be zero if skipped)."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cosigner",
            "type": "pubkey"
          },
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "feePaid",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "cosignerListing",
      "docs": [
        "Public directory entry for a professional human co-signer. Optional: plain",
        "cosigners (no listing) keep working; a listing adds fee routing + stats."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "feePerApproval",
            "type": "u64"
          },
          {
            "name": "active",
            "type": "bool"
          },
          {
            "name": "approvalsCount",
            "type": "u64"
          },
          {
            "name": "totalVolumeCosigned",
            "type": "u64"
          },
          {
            "name": "registeredAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          }
        ]
      }
    },
    {
      "name": "couponClip",
      "docs": [
        "Per (campaign, compartment) enrollment. Org-created; acts as an auxiliary",
        "allowlist entry (sponsored destinations pass the allowlist check via the",
        "clip) and carries the per-compartment rebate accounting."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaign",
            "type": "pubkey"
          },
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "rebateClaimed",
            "type": "u64"
          },
          {
            "name": "spendVolume",
            "type": "u64"
          },
          {
            "name": "enrolledAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                16
              ]
            }
          }
        ]
      }
    },
    {
      "name": "pendingSpend",
      "docs": [
        "Ephemeral. Created for an above-threshold spend; closed on approve (settle).",
        "An expired pending is inert (approve_spend rejects it past `expires_at`) but",
        "its rent is not auto-reclaimed — reclaiming it is a documented follow-up.",
        "`nonce` seeds it uniquely and, combined with `close`, makes it replay-proof."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "agentAuthority",
            "type": "pubkey"
          },
          {
            "name": "destinationOwner",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "expiresAt",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "policy",
      "docs": [
        "1:1 with a compartment. The only account written on every spend (rolling",
        "accumulator). Allowlist is pre-allocated to MAX so `set_policy` never reallocs."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "humanCosigner",
            "type": "pubkey"
          },
          {
            "name": "spendCapPerPeriod",
            "type": "u64"
          },
          {
            "name": "periodDuration",
            "type": "i64"
          },
          {
            "name": "windowStart",
            "type": "i64"
          },
          {
            "name": "spentInWindow",
            "type": "u64"
          },
          {
            "name": "maxAmountPerTx",
            "type": "u64"
          },
          {
            "name": "approvalThreshold",
            "type": "u64"
          },
          {
            "name": "allowlist",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "allowlistEnabled",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "protocolConfig",
      "docs": [
        "Singleton protocol config. Gates the fee skim on campaign funding — the",
        "protocol's single revenue point (the rebate hot path never pays fees)."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "feeDestination",
            "type": "pubkey"
          },
          {
            "name": "feeBps",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "rebateEvent",
      "docs": [
        "Emitted on every settled sponsored spend, including when the rebate paid",
        "out as zero (paused/expired/depleted campaign or per-compartment cap hit)."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "campaign",
            "type": "pubkey"
          },
          {
            "name": "compartment",
            "type": "pubkey"
          },
          {
            "name": "agent",
            "type": "pubkey"
          },
          {
            "name": "destination",
            "type": "pubkey"
          },
          {
            "name": "spendAmount",
            "type": "u64"
          },
          {
            "name": "rebateAmount",
            "type": "u64"
          },
          {
            "name": "timestamp",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "reputationRecord",
      "docs": [
        "Global per agent identity (keyed only by `agent_authority`), NOT scoped to an",
        "org — this is what makes reputation portable and third-party verifiable."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agentAuthority",
            "type": "pubkey"
          },
          {
            "name": "totalSettled",
            "type": "u64"
          },
          {
            "name": "spendCount",
            "type": "u64"
          },
          {
            "name": "violationsBlocked",
            "type": "u64"
          },
          {
            "name": "firstSeen",
            "type": "i64"
          },
          {
            "name": "lastActivity",
            "type": "i64"
          },
          {
            "name": "schemaVersion",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "treasury",
      "docs": [
        "One per organization. Holds USDC in a PDA-owned ATA — the single custodial/",
        "fiat surface where the off-chain card->USDC ramp lands funds. Cold: never",
        "written on the agent-spend hot path."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "totalDeposited",
            "type": "u64"
          },
          {
            "name": "totalAllocated",
            "type": "u64"
          },
          {
            "name": "compartmentCount",
            "type": "u32"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "reserved",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "updatePolicyArgs",
      "docs": [
        "Fields an org can update on an existing policy. Allowlist is capped at the",
        "pre-allocated MAX so this never needs a realloc."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "spendCapPerPeriod",
            "type": "u64"
          },
          {
            "name": "periodDuration",
            "type": "i64"
          },
          {
            "name": "maxAmountPerTx",
            "type": "u64"
          },
          {
            "name": "approvalThreshold",
            "type": "u64"
          },
          {
            "name": "humanCosigner",
            "type": "pubkey"
          },
          {
            "name": "allowlist",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "allowlistEnabled",
            "type": "bool"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "campaignSeed",
      "type": "bytes",
      "value": "[99, 97, 109, 112, 97, 105, 103, 110]"
    },
    {
      "name": "clipSeed",
      "type": "bytes",
      "value": "[99, 108, 105, 112]"
    },
    {
      "name": "compartmentSeed",
      "type": "bytes",
      "value": "[99, 111, 109, 112, 97, 114, 116, 109, 101, 110, 116]"
    },
    {
      "name": "cosignerSeed",
      "type": "bytes",
      "value": "[99, 111, 115, 105, 103, 110, 101, 114]"
    },
    {
      "name": "pendingSeed",
      "type": "bytes",
      "value": "[112, 101, 110, 100, 105, 110, 103]"
    },
    {
      "name": "policySeed",
      "type": "bytes",
      "value": "[112, 111, 108, 105, 99, 121]"
    },
    {
      "name": "protocolSeed",
      "type": "bytes",
      "value": "[112, 114, 111, 116, 111, 99, 111, 108]"
    },
    {
      "name": "reputationSeed",
      "type": "bytes",
      "value": "[114, 101, 112, 117, 116, 97, 116, 105, 111, 110]"
    },
    {
      "name": "treasurySeed",
      "docs": [
        "PDA seed prefixes. Distinct constants prevent seed collisions across account types."
      ],
      "type": "bytes",
      "value": "[116, 114, 101, 97, 115, 117, 114, 121]"
    }
  ]
};
