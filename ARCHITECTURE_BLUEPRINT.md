# Upswing BRL-Rail Agent — Technical Architecture Specification

> **Status:** Production Live on **Celo Mainnet (`chainId: 42220`)** — All 4 Loops House Sponsor Tracks Executed Onchain (**9 Track Execution TXs + 1 ERC-8004 `#10154` Registration TX = 10 Verified Celo Mainnet TXs**).  
> **Organization:** Upswing Labs (`ops@upswing-labs.dev` · `@upswinglabs`)  
> **Live Production Worker (`$0/mo` Free Tier):** `https://upswing-brlrail.upswing-labs.workers.dev`  
> **Public Repository:** `https://github.com/Upswing-Labs/celo-brl-rail-agent`  
> **Live Proofs JSON:** `https://upswing-brlrail.upswing-labs.workers.dev/api/proofs` · **Evidence Folder:** [`./evidence/`](./evidence/)  
> **Verification Baseline:** Every contract address, ABI selector, token decimal precision, EIP-712 domain (`"Real Brasileño"`), Textile FX minimum floor, Altana KeyStore fee, Self Agent ID `#231` ZK-passport attestation, and Agent Vault proxy enclave rule is verified live against Celo Mainnet RPC (`https://celo-rpc.publicnode.com`) and official sponsor endpoints.

---

## 1. Value Proposition & Named User (Real Job Done)

**Upswing BRL-Rail Agent** is a non-custodial Brazilian Real (`Ripio wBRL`) ↔ `USD₮` remittance rail, live machine-payable Celo `x402` FX intelligence API, and Zero-Ruin agent treasury system deployed on **Celo Mainnet (`42220`)**.

- **Named User & Real Job:** **Upswing Labs** (`https://upswinglabs.gumroad.com` · `https://upswing-br-landing.upswing-labs.workers.dev`), an independent Brazilian developer tools & automation studio earning international USD revenue (digital toolkits, bounties, x402 API settlements) that converts USD payouts into Brazilian Reais (`BRL` via PIX) to pay monthly BRL operating expenses (`R$ 999/mo` cloud & AI compute), alongside Brazilian remote developers facing identical USD→BRL repatriation friction.
- **Measurable Savings vs. Legacy Bank / SWIFT / PayPal Wires:**
  - **Cost:** Saves **`+R$ 25.10 (+$4.45)` per `$100` payout** (`+R$ 251 / +$44.50` per `$1,000`) versus traditional 4.5% FX + wire + IOF conversion (`>96%` cost reduction). Live round-trip corridor spread verified onchain at **`$0.0018`** on `1.10 USD₮ → 6.194169 wBRL → 1.098162 USD₮`.
  - **Speed:** **~2 seconds atomic finality** on Celo Mainnet + Ripio PIX off-ramp vs. **1–3 business days** for legacy bank wires.

### Four-Track Compliance Matrix (All 4 Live on Celo Mainnet)

| Loops House Track | Core Protocol & Enforcement | Live Mainnet Evidence |
|---|---|---|
| **Stablecoin Corridors (Textile FX)** | `USD₮ ↔ Ripio wBRL` + `USD₮ → CELO` via Textile `LimitOrderReactor` (`0xa9AA...35b3`) & `VaultOrderExecutor` (`0x01b0...42e2`), strict `quote.reactor === txSwap.to` + approval target/spender/cap guard, single ERC-8021 suffix (`["upswing_brlrail", "celo_3eb0fab28eb0"]`), plus independent payout guard (`validateIndependentRecipient`) | 4 ERC-8021 verified TXs: Leg 1 (`0x3eef...4e45`), Leg 2 (`0x5d1a...a061`), Gas (`0x0723...42d9`), Independent CeloPG Safe donation (`0x84ac...6382`, Block `84029580`) |
| **Smart Agentic Wallets (Altana)** | Dedicated EIP-7702 Smart Agentic Wallet (`0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7`) with `@altananetwork/sdk@1.2.0`: KeyStore-registered session key (`5 USDt / 30 wBRL / 0.50 CELO` daily cap, strict contract allowlist, UTC TTL), in-cap session execution, 1-tx `revokeSession()` kill-switch, and verified onchain post-revoke block | Grant (`0xf70a...0401`), Exec (`0x301b...8109`), Revoke (`0xce27...8ae1`), Explorer `/account/0xcF1E...64a7`, + reproducible SDK review [`altana-sdk#177`](https://github.com/altananetwork/altana-sdk/issues/177) |
| **Verified Agent Payments (Self Agent ID)** | Soulbound ZK-Passport **Self Agent ID `#231`** (`0xb286...D0a0`, strength `100`, `18+`, OFAC clean, zero PII). Edge Worker recovers `x-self-agent-*` EIP-191/Ed25519 signatures on Celo `SelfAgentRegistry`, fails closed (`HTTP 403`) on `/v1/x402/verified-fx-quote` (incl. zero-nullifier denial), grants `60%` x402 fee discount (`$0.002` vs `$0.005`), and enforces a per-isolate in-memory ZK nullifier daily quota (`3/day`; KV/DO upgrade path for multi-PoP). `/v1/x402/fx-quote` stays open at `$0.005` by design and surfaces `X-Self-Verification-Error` on invalid headers | Judge API (`agent-api.self.xyz/api/agent/info/42220/231`), live `$0.002 USD₮` x402 settlement (`0xa31c...734f`, Block `83992374`), live zero-passport signed-403 proof (`evidence/self_agent_live_signed_403_proof.json`), live `/self-agent` |
| **Online & Onchain Checkout (Agent Vault)** | Zero-credential mock token catalog (`21` `av_*` tokens, `zeroRawLeaksConfirmed: true`), URL-locked proxied login fill on `https://github.com/login` (`filledFieldKinds: [login_username, login_password]`, post-fill screenshot redacted & DOM snapshot refused with `sensitive_data_blocked`), live Celo x402 payment via `av_wallet_37qq8`, and live server-side per-tx spend cap block (`HTTP 403 limit_reached`) | Paid `$0.005 USD₮` Buy TX (`0x252a...0ede`), live `$0.019` over-cap block (`limitReason: "per_txn"`, `$0` spent), `/agent-vault` |

---

## 2. Authoritative Celo Mainnet (`chainId: 42220`) Contract & Token Registry

### 2.1 Token Contracts (Never Confuse Tokens with 18-Decimal Fee-Currency Adapters)

> **Critical Celo Safety Invariant:** Celo's 18-decimal fee-currency adapters (`0x0E2A...`, `0x2F25...`, `0x0357...`) report the same `symbol()` as the real 6-decimal ERC-20 tokens. Both `worker/src/corridor_fx.mjs` (`evaluateGuardCheck`) and `scripts/lib/config.mjs` explicitly block these adapter addresses from ever being targeted as swap/transfer/x402 assets.

| Token | Symbol | Decimals | Mainnet Token Address | Blocked Fee Adapter | x402 Rail | Exact EIP-712 `name` / `version` |
|---|---|---:|---|---|---|---|
| **Tether USD** | `USD₮` | **6** | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | `0x0E2A3e05bc9A16F5292A6170456A710cb89C6f72` | `eip3009` | `"Tether USD"` / `"1"` |
| **Ripio Real Brasileiro** | `wBRL` | **18** | `0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0` | *(none)* | `permit2` + `eip2612GasSponsoring` | **`"Real Brasileño"`** (UTF-8 `ñ`) / `"1"` |
| **Circle USDC** | `USDC` | **6** | `0xcebA9300f2b948710d2653dD7B07f33A8B32118C` | `0x2F25deB3848C207fc8E0c34035B3Ba7fC157602B` | `eip3009` | `"USDC"` / `"2"` |
| **Tether America USD** | `USA₮` | **6** | `0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771` | `0x0357EE22278c922e1D36cFe6b899269b161880C4` | `eip3009` | `"Tether America USD"` / `"1"` |
| **CELO** | `CELO` | **18** | `0x471EcE3750Da237f93B8E339c536989b8978a438` | Native | *(gas / swap)* | N/A |

### 2.2 Core Protocol Contracts (Celo Mainnet `42220`)

| Protocol | Contract | Mainnet Address | Verified Role |
|---|---|---|---|
| **ERC-8004** | `IdentityRegistry` | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | Agent NFT **`#10154`** (`register`, `setAgentURI`) |
| **ERC-8004** | `ReputationRegistry` | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | Onchain reputation & feedback registry |
| **Self Agent ID** | `SelfAgentRegistry` | `0xaC3DF9ABf80d0F5c020C06B04Cced27763355944` | Soulbound ZK-Passport proof-of-human registry (`#231`) |
| **Self Agent ID** | `SelfHumanProofProvider` | `0x4b036aFD959B457A208F676cf44Ea3ef73Ea3E3d` | Trusted proof provider asserted by edge verifier |
| **Self Agent ID** | `SelfReputation` / `SelfValidation` / `CeloAgentVisa` | `0x69Da...363f4` / `0x71a0...0577` / `0xCa97...5e109` | Ecosystem verification & visa registries |
| **Textile FX** | `LimitOrderReactor` | `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | Primary RFQ fill reactor (`executeBatch`, 2 bps fee folded in) |
| **Textile FX** | `VaultOrderExecutor` | `0x01b006d5c687bde182aa36F542f1f014144742e2` | Operator-Vault RFQ fill executor (`fill`) — explicitly allowlisted |
| **Textile FX** | `FeeController` | `0x356f4FBe18893997D2F893AE8860eD6060b4521d` | 2 bps taker fee controller |
| **Uniswap** | `Permit2` | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | Canonical Permit2 spender for gasless `wBRL` x402 |
| **Altana** | `KeyStore` | `0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c` | Public session-key verification & revocation registry |
| **Altana** | `KeyStoreController` | `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6` | `getRegistrationFeeInWei()` (~8.61 CELO/key) |
| **Altana** | `Orchestrator` v0.5.5 / `AccountImpl` v0.5.10 | `0xaf14...9751` / `0x4b5d...fa79` | EIP-7702 intent relay (`https://relay.altana.network`) |
| **Celo x402** | Hosted Facilitator Signer | `0x0d74D5Cefd2e7F24E623330ebE3d8D4cB45fFB48` | `https://api.x402.celo.org` (gasless EIP-3009 & Permit2 settler) |

---

## 3. System Architecture & Custody Boundaries

```mermaid
flowchart TB
    subgraph EDGE["Cloudflare Worker ($0 Free Tier, Zero Private Keys) — upswing-brlrail.upswing-labs.workers.dev"]
        ROUTER["worker/src/index.mjs (Compact ESM Router)"]
        DASH["dashboard_html.mjs (Obsidian Dark Live HUD)"]
        FX["corridor_fx.mjs (Live Levels + /v2/rfq/preview + Guard Check)"]
        SELF["self_agent_id.mjs + self_crypto.mjs (EIP-191/Ed25519 + Nullifier Quota)"]
        VAULT["agent_vault.mjs (Mock-Token Validator + HMAC Webhooks)"]
        MCP["mcp.mjs (Read-Only MCP 2025-06-18)"]
        META["agent_metadata.mjs (/agent.json, /altana, x402 v2 Challenges)"]
    end

    subgraph LOCAL["Client / Agent Execution Scripts (Node 22, Runtime Key Loading Only)"]
        CORR["run_textile_corridor.mjs (validateTextileExecutionPlan + ERC-8021)"]
        PG["run_public_goods_payout.mjs (validateIndependentRecipient + CeloPG Safe)"]
        ALT["run_altana_spend_guard.mjs (grant -> execute -> revokeSession)"]
        SELFCLI["run_self_agent_x402.mjs (Self #231 403->402->200 x402)"]
        VAULTCLI["run_agent_vault_x402.mjs (Proxy pay_request + 403 limit_reached)"]
    end

    subgraph CELO["Celo Mainnet (chainId: 42220) — ERC-8021: celo_3eb0fab28eb0"]
        FAC["api.x402.celo.org (USDt EIP-3009 + wBRL Permit2)"]
        ERC8004["ERC-8004 Identity #10154"]
        SELFREG["SelfAgentRegistry #231 (0xaC3D...5944)"]
        TEXTILE["Textile FX (LimitOrderReactor + VaultOrderExecutor)"]
        ALTANA["Altana Wallet 0xcF1E...64a7 + KeyStore 0x83b3...d27c"]
        AVPROXY["Agent Vault Proxy (proxy.agentvault.io + usebuy.ai)"]
    end

    ROUTER --> DASH & FX & SELF & VAULT & MCP & META
    FX -->|"GET /v2/rfq/levels & POST /v2/rfq/preview"| TEXTILE
    SELF -->|"eth_call SelfAgentRegistry"| SELFREG
    ROUTER <-->|"POST /verify & /settle"| FAC
    CORR & PG -->|"ERC-8021 Tagged TXs"| TEXTILE
    ALT -->|"EIP-7702 Session + Kill-Switch"| ALTANA
    SELFCLI -->|"Signed x-self-agent-* + EIP-3009"| ROUTER
    VAULTCLI -->|"av_wallet_37qq8 (Zero Keys)"| AVPROXY
```

### Strict Custody & Zero-Edge-Secret Posture
- **Zero private keys on Cloudflare Workers:** Edge infrastructure stores only public addresses, read-only protocol constants, and the optional `X402_API_KEY` facilitator secret. All firm swap, payout, ERC-8004, and Altana transactions are signed strictly client/script-side.
- **Gas & Relayer Attribution Disclosure:** Direct Textile FX corridor swaps, CeloPG independent public-goods payouts, ERC-8004 registration, and Altana `grantSession`/`revokeSession` are signed with our keys and tagged via ERC-8021 Schema 0 (`["upswing_brlrail", "celo_3eb0fab28eb0"]`). Gasless x402 settlements (`api.x402.celo.org`) and Altana EIP-7702 relayed executions use EIP-3009 / EIP-7702 authorizations where the relayer sponsors gas; attribution is verified via onchain signers/authorizers and our registered `PayTo` (`0x4d9E88F9bA578d546cdb620219f8F519fF11B1c0`).

---

## 4. Protocol Implementation & Security Invariants

### 4.1 ERC-8021 Single-Suffix Attribution (`scripts/lib/attribution.mjs`)
- **Wire Format (Schema 0):** `[CALLDATA] || ASCII("upswing_brlrail,celo_3eb0fab28eb0") || [0x21] || [0x00] || [16-byte 0x8021...8021]`.
- **Single-Tag & Double-Tag Protection:** Textile requests send `includeAttribution: false` (and `validateTextileExecutionPlan` inspects returned `txSwap.data` for any upstream suffix). Post-broadcast `verifyTransactionAttribution()` fetches the mined transaction (`tx.from`, `tx.to`, `tx.input`), verifies via `@celo/attribution-tags:verifyTx()`, and explicitly rejects nested/stacked suffixes (`doubleTagDetected === false`).
- **Receipt-Derived Status:** Live proof writers derive `mode: "LIVE_CONFIRMED"` strictly from `receipt.status === "success" && attributionVerification.verified`, never hardcoding success.

### 4.2 Textile FX Corridor Guardrails (`scripts/run_textile_corridor.mjs`)
1. **USD Spend Cap Across Both Directions (`evaluateCorridorUsdCap`):** Enforces `--max-usd` (default `$5.00`) for both `USD₮`-sell pairs (`usdt-wbrl`, `usdt-celo`) and `wBRL`-sell (`wbrl-usdt`, converting `wBRL` to USD via live Textile indicative quote before enforcing the cap and deriving `maxCapSellAtomic`).
2. **Pre-Broadcast Target & Approval Parity (`validateTextileExecutionPlan`):**
   - Asserts `txSwap.to` is a valid 20-byte address in `ALLOWLISTED_TEXTILE_REACTORS` (`LimitOrderReactor` or `VaultOrderExecutor`).
   - Asserts `quote.reactor.toLowerCase() === txSwap.to.toLowerCase()` whenever `quote.reactor` is present.
   - Asserts `spender` is in `ALLOWLISTED_TEXTILE_SPENDERS` (`LimitOrderReactor`, `VaultOrderExecutor`, `Permit2`).
   - When `txApproval` is returned, asserts `txApproval.to === sellToken`, selector `0x095ea7b3` (`approve(address,uint256)`), decoded spender matches `spender` and is allowlisted, and decoded amount `<= maxCapAtomic`.
   - Resets non-zero `USD₮` allowances to `0` before approving `takerPays`.
   - Enforces `expiresAt` (`>= 5s` remaining) and Textile minimum floors (`1.00 USD₮` forward, `1.05 USD₮` round-trip, `5.5 wBRL` reverse, `0.10 USD₮` `usdt-celo`).
3. **Permissionless No-Key Fallback:** `TEXTILE_API_KEY` is optional; when omitted, `run_textile_corridor.mjs --live` automatically signs Textile OpenAPI v2 EIP-191 `takerProof` (`authMode: "eip191_taker_proof"`).
4. **Independent Recipient Enforcement (`validateIndependentRecipient`):** Used by both `run_textile_corridor.mjs --recipient` and `run_public_goods_payout.mjs`; strictly rejects invalid addresses, zero address, and self-transfers (`recipient === sender`).

### 4.3 Native Celo x402 v2 Server (`worker/src/index.mjs` + `agent_metadata.mjs`)
- **Multi-Asset Acceptance:** `USD₮` (`eip3009`, `"Tether USD"` v1), Ripio `wBRL` (`permit2` + `extensions.eip2612GasSponsoring`, exact EIP-712 name `"Real Brasileño"` v1), `USDC` (`eip3009`, `"USDC"` v2), and `USA₮` (`eip3009`, `"Tether America USD"` v1).
- **Upstream-Failure No-Settle Protection:** Business logic (`computePayload()`) runs BEFORE calling `api.x402.celo.org/settle`. If strict upstream Textile pricing fails, the Worker returns `HTTP 502` with `settled: false` so payers are never charged for upstream errors.
- **Discovery Metadata:** Serves `GET /agent.json`, `/.well-known/agent-card.json`, `/.well-known/agent-registration.json`, `POST /mcp`, `GET /api/corridor/live`, `GET /api/corridor/preview`, `GET /api/proofs`, `GET /altana`, `GET /self-agent`, and `GET /agent-vault`.

### 4.4 Self Agent ID Verification & Per-Human Nullifier Quota (`worker/src/self_agent_id.mjs`)
- **Zero-Dependency Cryptographic Recovery (`self_crypto.mjs`):** Pure-ESM Keccak-256 + secp256k1 EIP-191 `ecrecover` + WebCrypto Ed25519 verification matching `@selfxyz/agent-sdk` (`keccak256(timestamp + METHOD + canonicalUrl + keccak256(rawBody))`). Identity is cryptographically recovered from the signature, never trusted from spoofable headers.
- **Live Celo Mainnet `SelfAgentRegistry` Checks (`self_agent_id.mjs#L336-L569`):** Verifies `isVerifiedAgent`, `getAgentId`, `hasHumanProof`, `isProofFresh`, `getProofProvider === selfProofProvider()`, replay window (`5 min`), fail-closed zero-nullifier rejection (`self_agent_nullifier_missing`), and optional Sybil limit.
- **Product Differentiation (`index.mjs#L710-L835`):**
  - Unsigned or unverified callers on `/v1/x402/verified-fx-quote` receive **`HTTP 403 DENIED_UNVERIFIED_AGENT`** prior to payment (reproducible without a passport via `node scripts/probe_self_gate_live.mjs`).
  - Verified callers (e.g. `#231`) unlock a **`60%` x402 fee discount** (`$0.002 USD₮` / `0.012 wBRL` vs `$0.005` / `0.03 wBRL`) with a fail-closed per-human ZK nullifier daily quota (`3/day`, stored per-isolate in-memory on `$0` Workers Free Tier; KV/Durable Object upgrade path for multi-PoP consistency). Standard `/v1/x402/fx-quote` remains open at `$0.005` by design and exposes `X-Self-Verification-Error` when invalid Self headers are sent.

### 4.5 Altana Smart Agentic Wallet Spend Guard (`scripts/run_altana_spend_guard.mjs`)
- Uses `@altananetwork/sdk@^1.2.0` (`createClient`, `createWallet`, `quoteGrantSession`, `grantSession`, `serializeSession`/`deserializeSession`, `execute`, `revokeSession`) with `appCode: ["upswing_brlrail", "celo_3eb0fab28eb0"]`.
- **Onchain Invariants Enforced on Wallet `0xcF1EDFB5C96b9Dd8718444C59BCC773FDF8364a7`:**
  - Daily spend caps: `5.00 USD₮`, `30 wBRL`, `0.50 CELO`.
  - Contract allowlist: `USD₮` (`approve`/`transfer`), `wBRL` (`approve`/`transfer`), `LimitOrderReactor`, `VaultOrderExecutor`, `Permit2`.
  - Time-bounded `24h` TTL expiry (`expiryUnix: 1795979137` / `2026-11-29T19:05:37Z`) + KeyStore registration (`0x83b3...d27c`) + zero-spend allowlisted `approve(LimitOrderReactor, 0)` session execution + 1-tx monotonic `revokeSession()` emergency kill-switch + strict `classifyPostRevokeError` verification confirming `"Key hash ... is unknown"` rejection (never treating network errors as valid revocations). All 3 TX receipts and live EIP-7702 delegation bytecode are independently verifiable via `GET /altana` and `node scripts/verify_altana_onchain.mjs`.
- **Reproducible SDK Review Filed:** [`altananetwork/altana-sdk#177`](https://github.com/altananetwork/altana-sdk/issues/177) documenting 3 mainnet edge cases (nonce>0 EOA EIP-7702 auth, unitemized ~10% CELO KeyStore buffer in `quoteGrantSession`, and post-revoke `"unknown"` retryable error + `/wallet/` 404 vs `/account/`).

### 4.6 Agent Vault Zero-Credential Proxy & Spend Rules (`worker/src/agent_vault.mjs`)
- **Mock-Token-Only Guardrail (`POST /api/agent-vault/validate-tokens`):** Enforces official `av_*` token grammar, blocks raw card PANs (Luhn check), raw 32-byte private keys, and plaintext passwords (`HTTP 403 raw_credential_blocked`), enforces HTTPS URL-locking (`destination_unauthorized`), and mirrors Agent Card per-tx/daily spend rules (`limit_reached`).
- **Signed Webhook Verification (`POST /api/agent-vault/webhook`):** Verifies `X-AgentPay-Signature: t=...,v1=...` via WebCrypto HMAC-SHA256, constant-time compare, 5-minute replay window, and event-ID deduplication.
- **Live Enclave + Celo x402 Proof:** Executed zero-credential proxied login fill on `https://github.com/login` (`av_login_github_*`, `deniedCount: 0`, post-fill screenshot redacted & DOM snapshot blocked with `sensitive_data_blocked`), paid `$0.005 USD₮` via `av_wallet_37qq8` on `gateway.usebuy.ai`, and confirmed live server-side refusal (`HTTP 403 code: "limit_reached"`, `sent: false`) on a `$0.019` over-cap call.

---

## 5. Modular Repository Layout (Every Module `<45 KB` for Full Auditability)

```text
celo-brl-rail-agent/
├── package.json                     # Root build/test/verify scripts (`npm run verify`)
├── README.md                        # Judge-first overview, proof ledger & repro commands
├── ARCHITECTURE_BLUEPRINT.md        # This specification
├── enrollment_config.json           # Public Loops House manifest (no secrets)
├── assets/                          # Sanitized 512x512 PNG & SVG brand assets
├── worker/
│   ├── wrangler.jsonc               # $0 Cloudflare Workers config (zero private keys)
│   └── src/
│       ├── index.mjs                # Compact HTTP router (~42 KB)
│       ├── constants.mjs            # Verified Celo contracts, x402 assets & live proofs
│       ├── corridor_fx.mjs          # Live Textile levels/preview client & Zero-Ruin guard
│       ├── agent_metadata.mjs       # ERC-8004, x402 v2 challenge & Altana status builders
│       ├── dashboard_html.mjs       # Obsidian Dark interactive dashboard & SVG icon
│       ├── mcp.mjs                  # Read-only MCP 2025-06-18 JSON-RPC router
│       ├── self_agent_id.mjs        # Track 3 Self Agent ID verifier & nullifier quota
│       ├── self_crypto.mjs          # Pure-ESM Keccak-256 + secp256k1/Ed25519 crypto
│       └── agent_vault.mjs          # Agent Vault mock-token, URL-lock & HMAC guardrails
├── scripts/
│   ├── package.json                 # viem, @celo/attribution-tags, @altananetwork/sdk, @selfxyz/agent-sdk
│   ├── lib/{config,attribution}.mjs # Contract registry, zero-leak env loader, ERC-8021 lib
│   └── *.mjs                        # Safe dry-run by default; --live writes to evidence/runs/
├── evidence/                        # Sanitized live Celo Mainnet proof JSONs (all 4 tracks)
└── tests/
    └── test_worker_and_scripts.mjs  # Zero-key Node 22 automated suite (`npm run verify`)
```

---

## 6. Critical Celo Mainnet Engineering Pitfalls Solved

1. **`wBRL` EIP-712 Name Is Spanish (`"Real Brasileño"`):** Using `"wBRL"` breaks Permit2/EIP-2612 signatures on `api.x402.celo.org`.
2. **`extensions.eip2612GasSponsoring` Required for Gasless `wBRL`:** Omitting it causes fresh payers to fail with `412 permit2_allowance_required`.
3. **18-Decimal Celo Fee-Currency Adapters:** Explicitly blocked (`0x0E2A...`, `0x2F25...`, `0x0357...`) to prevent $10^{12}$ precision mismatches.
4. **Textile Minimum Floors & `wbrl-usdt` USD Cap:** Enforces `>= 1.00 USD₮` forward (`>= 1.05 USD₮` round-trip) and converts `wBRL` sell sizes to USD before applying `--max-usd`.
5. **Textile `VaultOrderExecutor` + Non-Zero `USD₮` Reset:** Allowlists both `LimitOrderReactor` and `VaultOrderExecutor`, enforces `quote.reactor === txSwap.to`, and resets non-zero `USD₮` allowances to `0`.
6. **ERC-8021 Single-Suffix Hygiene:** Sets `includeAttribution: false` on Textile, checks upstream calldata, appends `["upswing_brlrail", "celo_3eb0fab28eb0"]` once, and asserts `doubleTagDetected === false`.
7. **Non-Destructive Dry-Runs & Evidence Integrity:** Dry-runs print JSON to `stdout` without mutating committed `evidence/*.json` files; live scripts write timestamped receipts under `evidence/runs/` unless `--overwrite-evidence` is explicitly passed.
