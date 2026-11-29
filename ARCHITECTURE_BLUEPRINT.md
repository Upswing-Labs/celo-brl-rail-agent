# Upswing BRL-Rail Agent — Code-Ready Architecture Blueprint

> **Document Scope:** Original pre-build architecture & protocol research blueprint (retained for full contract/fee verification traceability). For the live shipped 4-track implementation, deployed mainnet transaction receipts, and the `--recipient` independent post-swap payout CLI, see [`README.md`](./README.md) and [`./evidence/`](./evidence/).
> **Hackathon:** Loops House — *Agents Open for Business* (Celo Mainnet `chainId: 42220`)  
> **Timeline:** Closes **Mon 7 Dec 2026, 09:00 GMT** · AskBots Review Round 2 **Fri 4 Dec** · Winners **Fri 11 Dec** (1 day before Dec 12 survival gate)  
> **Target Prize Ceiling:** Up to **2 winning tracks = `$1,750 CELO` + `30,000 Altana XP`**  
> - **Track 1 — Stablecoin Corridors (Textile FX):** 1st `$1,000` · 2nd `$600` · 3rd `$400` (`USD₮ ↔ Ripio wBRL`)  
> - **Track 2 — Altana Smart Agentic Wallets:** 1st `$750 + 25,000 XP` · 2nd `$250 + 10,000 XP` + **`5,000 XP` Product Review** (stackable with use-case prize!)  
> **Public Edge Endpoint:** `https://upswing-brlrail.upswing-labs.workers.dev` (`$0.00` Cloudflare Workers Free Tier)  
> **Verification Status:** All addresses, ABIs, token decimals, EIP-712 domains, live swap minimums, facilitator configs, and Altana KeyStore registration fees were verified live against Celo Mainnet RPC (`https://celo-rpc.publicnode.com`), `https://api.x402.celo.org/supported`, `https://api.x402.celo.org/api/config`, `https://api.textilecredit.com/v2/rfq/levels?chainId=42220`, `https://gateway.usebuy.ai/v1/catalog`, `@altananetwork/sdk@1.2.0`, and `https://www.loops.house/agents-open-for-business`.

---

## 1. Executive One-Line Value Proposition & System Overview

**What Upswing BRL-Rail Agent does (for judges' 25% Value Proposition rubric):**  
*Upswing BRL-Rail is a non-custodial Brazilian freelancer & creator cross-border settlement agent on Celo Mainnet that receives USD₮/USDC/wBRL (including per-request x402 micropayments), verifies live FX/macro context via `usebuy.ai`, converts `USD₮ → Ripio wBRL` via Textile FX RFQ, and pays Brazilian contractors in `wBRL` (off-rampable via Ripio PIX) — all executed strictly inside an Altana Smart Agentic Wallet session key with onchain spend caps, contract allowlists, UTC expiry, and 1-tx Kill-Switch revocation (SURVIVOR-OS Zero-Ruin Spend Guard onchain).*

### Why This Single Architecture Cleanly Wins BOTH Tracks

| Mandatory Requirement | Track 1: Stablecoin Corridors (Textile FX) | Track 2: Altana Smart Agentic Wallets | How Upswing BRL-Rail Satisfies It |
|---|---|---|---|
| **Network** | Celo Mainnet (`42220`) only | Celo Mainnet (`42220`) only | 100% Celo Mainnet (`eip155:42220`), Sepolia only in unit/staging refs |
| **Agent Identity** | ERC-8004 required | ERC-8004 required | Single Altana Smart Wallet owns ERC-8004 NFT (`0x8004A169...`) with `x402Support: true` + `8004scan.io` metadata |
| **Attribution** | ERC-8021 tag in every tx + register `PayTo` | ERC-8021 tag in every tx + Altana wallet address in submission | `createClient({ chains: [CELO], appCode: ["upswing_brlrail", CELO_ASSIGNED_CODE] })` + `PayTo` registered at Loops House |
| **Corridor Conversion** | ≥1 tagged Textile FX conversion in listed corridor (`USD₮ ↔ wBRL`) | N/A | Atomic Altana batch `[approve(0)?, approve(takerPays), swap]` to Textile `LimitOrderReactor` / `VaultOrderExecutor` |
| **External Payout** | `wBRL` payout reaches recipient **outside team** | N/A | Real Brazilian freelancer/creator recipient wallet (independent user) receives `wBRL` + Ripio PIX off-ramp deep link |
| **Non-Custodial Guardrails** | Financial guardrails in code | Spend cap + contract allowlist + expiry onchain + **demo shows `revokeSession` stopping agent** | SURVIVOR-OS Zero-Ruin Spend Guard enforced at Altana EIP-7702 account + KeyStore (`revokeSession` live kill-switch drill!) |
| **x402 & `usebuy.ai`** | Optional (`usebuy.ai` counts as real use; local-currency x402 API explicitly listed as top idea!) | Explicitly in scope (*"Agents that pay their own way over x402 inside that cap"*) | **Seller:** Public CF Worker charges `USD₮`, `USDC`, `USA₮`, and `wBRL` via `api.x402.celo.org`. **Buyer:** Agent calls `usebuy.ai` (`$0.005 USD₮`) inside session spend cap |
| **Anti-Gaming** | No arbitrage, no self-trading, no Textile maker | Real user + real job done | Zero wash-trading; real Brazilian contractor job + public utility x402 FX-corridor signal API callable by other hackathon agents |

---

## 2. Authoritative Celo Mainnet (`chainId: 42220`) Contract & Token Registry

Every address below was verified via `eth_getCode` / `eth_call` on Celo Mainnet (`https://celo-rpc.publicnode.com`) and official live protocol manifests.

### 2.1 Token Contracts (NEVER Confuse Tokens with Fee-Currency Adapters!)

> **CRITICAL GOTCHA:** Celo's `USD₮` and `USA₮` 18-decimal fee-currency adapters report the **identical** `name()` and `symbol()` as the real 6-decimal tokens! Quoting or transferring against an adapter causes a $10^{12}$ unit catastrophe. Always use the **Token Address** for ERC-20 transfers, Textile FX, Altana spend caps, and x402 `asset`; use the **Fee-Currency Adapter** ONLY in Celo native `feeCurrency` transaction fields.

| Token | Symbol | Decimals | Mainnet Token Address | Celo `feeCurrency` Adapter | x402 Transfer Rail | x402 `extra.name` (EXACT!) | x402 `extra.version` | ERC-1271 on EIP-3009? |
|---|---|---:|---|---|---|---|---|---|
| **Tether USD** | `USD₮` | **6** | `0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e` | `0x0E2A3e05bc9A16F5292A6170456A710cb89C6f72` | `eip3009` | `"Tether USD"` | `"1"` | **YES** (impl `0xbf83...7b98` has `0xcf092995` + `0x1626ba7e`) |
| **Circle USDC** | `USDC` | **6** | `0xcebA9300f2b948710d2653dD7B07f33A8B32118C` | `0x2F25deB3848C207fc8E0c34035B3Ba7fC157602B` | `eip3009` | `"USDC"` | `"2"` | **YES** (FiatTokenV2_2 `0xcf092995`) |
| **Tether America USD** | `USA₮` | **6** | `0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771` | `0x0357EE22278c922e1D36cFe6b899269b161880C4` | `eip3009` | `"Tether America USD"` | `"1"` | **YES** (impl `0xdcc9...3e59` has `0xcf092995` + `0x1626ba7e`) |
| **Ripio Real Brasileiro** | `wBRL` | **18** | `0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0` | *(not a fee currency)* | `permit2` (+ `eip2612GasSponsoring`) | `"Real Brasileño"` | `"1"` | Via `Permit2` (ERC-1271 native) |
| **CELO (Native / ERC-20)** | `CELO` | **18** | `0x471EcE3750Da237f93B8E339c536989b8978a438` | Native (`0x0000...0000`) | *(not x402)* | N/A | N/A | N/A |

> **CRITICAL `wBRL` EIP-712 DOMAIN WARNING:** On-chain `wBRL.name()` returns `"Real Brasileño"` (Spanish `ñ`, UTF-8!) — **NOT** `"wBRL"` and **NOT** `"Real Brasileiro"`. Passing `"wBRL"` in x402 `extra.name` causes EIP-2612 / Permit2 signature verification to fail!

### 2.2 Core Protocol Contracts on Celo Mainnet (`42220`)

| Protocol | Contract | Mainnet Address | Verified Purpose |
|---|---|---|---|
| **ERC-8004** | `IdentityRegistry` (`AgentIdentity`) | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | ERC-721 agent identity NFT (`register`, `setAgentURI`, `setAgentWallet`) |
| **ERC-8004** | `ReputationRegistry` | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | Onchain agent ratings (`giveFeedback`, `getClients`, `getSummary`) |
| **Textile FX** | `LimitOrderReactor` (UniswapX v2.1.0 fork) | `0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3` | Primary RFQ swap settlement (`executeBatch`) |
| **Textile FX** | `VaultOrderExecutor` | `0x01b006d5c687bde182aa36F542f1f014144742e2` | Operator-Vault RFQ fill executor (`fill`) — **MUST also be allowlisted!** |
| **Textile FX** | `FeeController` (2 bps / 0.02% taker fee) | `0x356f4FBe18893997D2F893AE8860eD6060b4521d` | Protocol fee controller (already folded into `quote.takerPays`) |
| **Uniswap / Canonical** | `Permit2` | `0x000000000022D473030F116dDEE9F6B43aC78BA3` | Canonical signature transfer spender for `wBRL` x402 & Permit2 rails |
| **Altana** | `KeyStore` | `0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c` | Public onchain session-key registry (source of `KeyRegistered` events for XP!) |
| **Altana** | `KeyStoreController` | `0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6` | `initialRegisterKey`, `registerKey`, `getRegistrationFeeInWei()` |
| **Altana Relay** | `Orchestrator` v0.5.5 | `0xaf140d0416a994aebb3fa6212b16ce6700f09751` | EIP-7702 intent execution relay (`https://relay.altana.network`) |
| **Altana Relay** | `AccountImplementation` v0.5.10 | `0x4b5d20cd8a3927b500540d9bccddc27385c9fa79` | Smart Agentic Wallet delegated code (enforces spend cap, allowlist, expiry) |
| **Celo x402** | Hosted Facilitator Signer | `0x0d74D5Cefd2e7F24E623330ebE3d8D4cB45fFB48` | `https://api.x402.celo.org` (gas sponsor & settler) |
| **Celo Sepolia (Staging)** | ERC-8004 Identity / Altana KeyStore / USDC | `0x8004A818BFB912233c491871b3d84c89A494BD9e` / `0xCC3df52B6aD826781AAD86EcEB1459ed0b1Ae3F6` / `0x01C5C0122039549AD1493B8220cABEdD739BC44E` | Staging/testing only (note: Textile FX has NO Celo Sepolia reactor; Textile testnets are BSC 97 & Base Sepolia 84532 only) |

### 2.3 Pinned NPM Package Versions (Verified Live on npm Registry)

```json
{
  "dependencies": {
    "@altananetwork/sdk": "^1.2.0",
    "@celo/attribution-tags": "^0.7.0",
    "@x402/core": "^2.32.0",
    "@x402/evm": "^2.32.0",
    "@x402/extensions": "^2.32.0",
    "@x402/hono": "^2.32.0",
    "hono": "^4.7.0",
    "viem": "^2.45.0"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20261101.0",
    "typescript": "^5.8.0",
    "wrangler": "^4.0.0"
  }
}
```
> **Why `@altananetwork/sdk@^1.2.0` is MANDATORY:** Version `1.0.0` added Celo, `1.1.0` added x402 v2 `PAYMENT-REQUIRED` header parsing, and **`1.2.0`** added `fetchWithX402` spend-cap enforcement (`spend_limit_exceeded`) + native ERC-8021 `appCode` attribution tags!  
> **Global CLI for `usebuy.ai`:** `npm i -g @celo/buy@0.8.8` (requires Node.js ≥ 22).

---

## 3. CRITICAL FEASIBILITY AUDIT: Free Faucets vs. Live Mainnet Floors & Fees

Before writing a single line of code, we measured EVERY live fee and minimum on Celo Mainnet. **Two hard onchain thresholds exceed the free hackathon faucets and MUST be solved architecturally:**

### 3.1 Verified Free Hackathon Faucets (`$0.00` Cost)
- **CELO Faucet:** `https://app.faucetdrops.io/faucet/celo-agentic-hackathons-celo-3585` · Code: **`PM2M4C`** → **`0.25 CELO`** (~`$0.0145` at live Textile rate `17.28 CELO / USD₮`).
- **USD₮ Faucet:** `https://app.faucetdrops.io/faucet/celo-agentic-hackathons-usdt-c654` · Code: **`QXO4ND`** (3rd char = letter `O`) → **`0.10 USD₮`** (`100,000` atomic units).
- **Celo x402 Facilitator Credits:** `https://x402.celo.org` (connect wallet + **MUST click "Sign in with GitHub"** — clicking Skip grants testnet credits only!) → **`100 FREE mainnet settlements`** (`GET /api/config` → `freeCredits.mainnet: 100`).
- **Cloudflare Workers Free Tier:** `100,000 req/day`, zero KV/D1/R2 required → **`$0.00`**.

### 3.2 Live Cost & Minimum Matrix (Measured Onchain)

| Operation | Live Measured Cost / Floor | Covered by Free Faucets (`0.25 CELO` + `0.10 USD₮`)? | Critical Engineering Notes |
|---|---|:---:|---|
| **ERC-8004 `register()` + `setAgentURI()`** | `0 CELO` protocol fee + ~`0.03–0.05 CELO` gas (`200 gwei` live) | **YES** (~20% of `0.25 CELO`) | Leaves ~`0.20 CELO` for ~10 standard Celo txs |
| **`usebuy.ai` Paid Calls (`USD₮`)** | **`$0.0036`–`$0.005` USD₮/call** (gasless EIP-3009!) | **YES** (20 calls at `$0.005`!) | Verified live `402` on `/v1/social/x/posts/search` = `5000` atomic USD₮ (`$0.005`) |
| **x402 Seller Settlements (`api.x402.celo.org`)** | `1 free credit` / settlement (100 free mainnet credits!) | **YES** (`$0.00`) | After 100 credits: gas at cost + `0.3%` (`30 bps`) |
| **BLOCKER #1: Textile FX `USD₮ ↔ wBRL` Firm Swap** | **`1.00 USD₮` min** (`1000000` raw) forward; **`5.7651 wBRL` min** reverse | **NO (`10×` gap vs `0.10 USD₮` faucet!)** | `/v2/rfq/preview` returns 200 down to `$0.01`, **hiding the floor**, but `/v2/rfq/request` rejects `< 1.00 USD₮` with `HTTP 400`. **Round-trip trap:** `$1.00 USD₮ → 5.76395 wBRL` is `0.00115 wBRL` below the reverse floor (`5.7651 wBRL`); use **`≥ 1.05 USD₮`** (`1.10 USD₮` safe) for round-trip! |
| **BLOCKER #2: Altana KeyStore Registration (`getRegistrationFeeInWei`)** | **`8.5676 CELO` / key** (~`$0.50`); **`17.135 CELO`** (~`$0.99`) on first `grantSession` (admin + session) | **NO (`68×` gap vs `0.25 CELO` faucet!)** | Live `eth_call` to `0x47bA5fc2...fd1D6` (`0x878c6d97`) = `8567573652860421545 wei`. Paid **strictly in native CELO** (cannot use stablecoin!). First admin action ALWAYS prepends `initialRegisterKey(admin)` (`8.57 CELO`) even with `register: false` — and `xp.altana.network` REQUIRES `register: true` (`KeyRegistered` event)! |

> **Total Mainnet Working Capital Required Beyond Free Faucets:**  
> `17.20 CELO` (`~$1.00` for Altana KeyStore admin + session registration + gas) + `1.10 USD₮` (`~$1.10` for Textile FX `USD₮ → wBRL` swap + external payout) = **`~$2.10 USD` total**.

### 3.3 Zero-Upfront-Spend Capital Resolution Strategy (3 Honest, Compliant Paths)

We do **NOT** Sybil faucets, wash-trade, or breach SURVIVOR-OS's `$0.00` real-spend policy (`config/policy.json: max_spend_usd = 0.0`). Instead, we execute in this exact order:

1. **Phase 0 (Day 1 — Strictly `$0.00` Faucet Bootstrapping):**
   - Claim **one** honest `0.25 CELO` (`PM2M4C`) and **one** honest `0.10 USD₮` (`QXO4ND`).
   - Deploy `upswing-brlrail.upswing-labs.workers.dev` (Cloudflare Free Tier) + configure GitHub-linked `X402_API_KEY` (100 free mainnet settlements).
   - Register `PayTo` address & public GitHub repo on Loops House → obtain our official `celo_...` ERC-8021 attribution tag **BEFORE** sending our first mainnet tx!
   - Register our agent on `agent402.tools` (`POST https://agent402.tools/api/index/register`) + open a `celo-org/buy-skill` listing PR/issue so other ERC-8004 hackathon agents immediately discover and call our `$0.005–$0.02` BRL FX-Corridor Intelligence endpoint!
   - Execute 2–3 real `$0.005 USD₮` calls on `usebuy.ai` using the `0.10 USD₮` faucet to populate live Brazilian FX/market sentiment signals.
2. **Phase 1 (Zero-Team-Spend Funding of the `$2.10` Mainnet Gap — Pick Best Available Before Dec 3):**
   - **Option 1A — Organic x402 Revenue + Textile `USDT → CELO` Micro-Swap:** Revenue earned at our registered `PayTo` wallet from independent agents/users calling our live x402 Worker funds BOTH the `1.10 USD₮` corridor job AND `17.2 CELO` (note: Textile `USDT → CELO` has a verified **`0.10 USD₮` minimum**, so `$1.00 USD₮` converts straight into `~17.28 CELO` onchain!).
   - **Option 1B — Named Independent User Self-Funded Non-Custodial Flow (`$0.00` Team Spend):** Because Altana is non-custodial, our named real-world Brazilian freelancer/client user funds their **own** Altana Smart Agentic Wallet with `~$2.50` (`18 CELO` + `1.20 USD₮`) to execute their actual cross-border BRL payout job — **simultaneously satisfying `$0.00` team spend AND the 25% "named independent user" judging rubric!**
   - **Option 1C — Ask Altana / Celo DevRel in Telegram (`t.me/+8nOYcIdypZliYjVh` & `t.me/celoagenthackathons`) + Human Gate:** Ask whether Altana offers a hackathon builder KeyStore fee rebate/voucher on Celo Mainnet (since `0.25 CELO` faucet cannot cover `17.14 CELO` KeyStore fee!). *Bonus:* Documenting this exact `0.25 CELO` vs `17.135 CELO` mismatch with live `getRegistrationFeeInWei()` telemetry is also a prime **5,000 XP Altana Product Review** contribution! If neither organic x402 revenue nor user self-funding closes the `$2.10` gap by **Dec 3**, surface an explicit **Human-Only Approval Gate** (`spend_gt_zero` per `config/policy.json`) to decide on a `~$2.50` treasury micro-allocation before AskBots Round 2 (Dec 4).

---

## 4. End-to-End System Architecture

```mermaid
flowchart TB
    subgraph HUMAN["Human Owner / Brazilian Freelancer Client (Self-Custody)"]
        ADM["Admin Key (Offline / Passkey / Owner CLI)"]
        RECIP["External Recipient Wallet (Brazilian Freelancer / Creator, Outside Team)"]
        RIPIO["Ripio PIX Off-Ramp (ramp.ripio.com -> BRL via PIX)"]
    end

    subgraph ALTANA["Altana Smart Agentic Wallet (EIP-7702 on Celo 42220)"]
        WALLET["Smart Account Address (Unified PayTo + Taker + ERC-8004 Owner)"]
        KS["Altana KeyStore 0x83b3...d27c (Public Verification + XP)"]
        SESS["Scoped Session Key (Zero-Ruin Guard: Spend Cap + Allowlist + UTC Expiry)"]
        ADM -->|"1. grantSession() + register:true"| WALLET
        ADM -->|"Kill-Switch: revokeSession() (1 tx)"| WALLET
        WALLET -->|"KeyRegistered event"| KS
    end

    subgraph AGENT["Upswing BRL-Rail Autonomous Agent Runtime (Node 22 / TypeScript)"]
        ORCH["Corridor Orchestrator + Policy Pre-Flight"]
        GUARD["Local Zero-Ruin Guard (Matches SURVIVOR-OS policy.json)"]
        ORCH <--> GUARD
        ORCH -->|"Signs with Session Key ONLY (Never holds Admin Key)"| SESS
    end

    subgraph PROTOCOLS["Celo Mainnet Protocols (Every tx tagged ERC-8021)"]
        ERC8004["ERC-8004 Identity 0x8004A169... + Reputation 0x8004BAa1..."]
        BUY["usebuy.ai Gateway (x402 $0.005 USDt: X FX/Macro Intel)"]
        TEXTILE["Textile FX v2 RFQ (api.textilecredit.com/v2) + LimitOrderReactor 0xa9AA..."]
        WALLET -->|"ERC-8004 NFT + Metadata URI"| ERC8004
        SESS -->|"fetchWithX402 (inside USDt daily cap)"| BUY
        SESS -->|"Atomic batch: approve + swap (ERC-8021 tagged)"| TEXTILE
        TEXTILE -->|"Settled Ripio wBRL (18 dec)"| WALLET
        SESS -->|"wBRL transfer() (ERC-8021 tagged)"| RECIP
        RECIP -->|"Optional PIX cashout"| RIPIO
    end

    subgraph EDGE["Cloudflare Worker ($0 Free Tier): upswing-brlrail.upswing-labs.workers.dev"]
        API["Public x402 BRL-FX Signal & Remittance-Quote API + MCP + .well-known"]
        FAC["Celo Hosted x402 Facilitator (api.x402.celo.org, 100 free mainnet credits)"]
        EXTAGENT["Other ERC-8004 Hackathon Agents & Independent Users"]
        EXTAGENT -->|"HTTP 402 -> Pay USDt / USDC / USAt / wBRL"| API
        API <-->|"POST /verify + POST /settle (X-API-Key secret)"| FAC
        FAC -->|"Direct Payer -> PayTo settlement (gasless)"| WALLET
    end
```

### Unified Single-Wallet Identity Invariant
One Altana Smart Agentic Wallet address (`WALLET_ADDRESS`) on Celo Mainnet holds ALL four roles cleanly:
1. **Altana KeyStore Wallet** → earns onchain Altana XP (`3,000 XP` onboarding + `300 XP`/session + up to `25,000 XP` prize + `5,000 XP` review) directly on `xp.altana.network`.
2. **ERC-8004 Identity Owner (`agentWallet`)** → minted to `WALLET_ADDRESS` on `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`, indexed on `8004scan.io`.
3. **Textile FX `taker`** → executes `USD₮ → wBRL` swaps and `wBRL` external payouts via its scoped session key (`appCode: ["upswing_brlrail", CELO_ASSIGNED_CODE]`).
4. **Cloudflare Worker `PayTo` Address** → receives x402 settlements (`USD₮`, `USDC`, `USA₮`, `wBRL`) directly onchain. **ZERO private keys ever live on Cloudflare Workers** (only `X402_API_KEY` secret + read-only public `PAY_TO_ADDRESS`).

---

## 5. Protocol-by-Protocol Code-Ready Specifications

### 5.1 ERC-8004 Agent Identity & Metadata (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`)

- **Celo Mainnet Identity Registry:** `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
- **Celo Mainnet Reputation Registry:** `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63`
- **Registration Cost:** `0 CELO` protocol fee (`nonpayable`) + `~0.03–0.05 CELO` gas (`~180k gas @ 200 gwei`).
- **Two-Phase Binding Flow:**
  1. Host `https://upswing-brlrail.upswing-labs.workers.dev/.well-known/agent-registration.json` (served by our Cloudflare Worker with `Cache-Control: public, max-age=300` and CORS `*`).
  2. When our Altana wallet executes its first confirmed action (`grantSession`), `@altananetwork/sdk@1.2.0` **auto-registers** an ERC-8004 NFT with onchain metadata tag `createdWith = altana`! Pass our custom `agentIdentity` config on `createClient`, capture `agentId` from `result.agentIdentities[0].agentId` (or from `Registered(uint256 indexed agentId, string agentURI, address indexed owner)` event logs — NEVER from simulation return value!).
  3. Update our hosted JSON with the mined `agentId` inside `registrations[]`, then call `setAgentURI(agentId, "https://upswing-brlrail.upswing-labs.workers.dev/.well-known/agent-registration.json")` (or `setErc8004AgentUri`) so `8004scan.io` verifies cross-domain ownership and `x402Support: true`!

> **Security Rule (from Altana docs):** NEVER grant `{ to: ERC8004_REGISTRY }` without selectors to a session key (that would expose `transferFrom` / `setApprovalForAll` / `setAgentWallet`). Either execute `setAgentURI` from the admin key once, or use `erc8004RegisterPermissions(42220)` which strictly restricts to `register(string,(string,bytes)[])` and `setAgentURI(uint256,string)`.

#### Exact Hosted Registration JSON (`/.well-known/agent-registration.json`)
```json
{
  "type": "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
  "name": "Upswing BRL-Rail Agent",
  "description": "Non-custodial Brazilian Real (wBRL) cross-border remittance, Textile FX USDt<->wBRL corridor routing, and live Celo FX microstructure signal API protected by Altana onchain session caps.",
  "image": "https://upswing-brlrail.upswing-labs.workers.dev/icon.svg",
  "services": [
    {
      "name": "web",
      "endpoint": "https://upswing-brlrail.upswing-labs.workers.dev"
    },
    {
      "name": "x402",
      "endpoint": "https://upswing-brlrail.upswing-labs.workers.dev/api/v1/brl-signal"
    },
    {
      "name": "MCP",
      "endpoint": "https://upswing-brlrail.upswing-labs.workers.dev/mcp",
      "version": "2025-06-18"
    },
    {
      "name": "A2A",
      "endpoint": "https://upswing-brlrail.upswing-labs.workers.dev/.well-known/agent-card.json",
      "version": "0.3.0"
    }
  ],
  "x402Support": true,
  "active": true,
  "supportedTrust": ["reputation"],
  "registrations": [
    {
      "agentId": 0,
      "agentRegistry": "eip155:42220:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"
    }
  ]
}
```
*(Replace `agentId: 0` with the exact mined `uint256` from the `Registered` receipt event and redeploy the Worker.)*

---

### 5.2 ERC-8021 Attribution Tags (`@celo/attribution-tags@0.7.0` + Altana Native Support)

- **Exact Schema 0 Wire Layout (appended to trailing bytes of calldata):**
  ```text
  [ORIGINAL_CALLDATA] || [ASCII_CODES_COMMA_SEPARATED] || [1-byte CODES_LENGTH] || [0x00 SCHEMA_ID] || [16-byte MARKER]
  ```
  - `ERC_MARKER` (16 bytes): `0x80218021802180218021802180218021`
  - `SCHEMA_ID` (1 byte): `0x00`
  - `CODES_LENGTH` (1 byte): total byte length of UTF-8/ASCII comma-separated codes (max `255` bytes; each code matches `/^[a-z0-9_]{1,32}$/`).
  - Example for `["altana", "upswing_brlrail", "celo_xxxxxxxxxxxx"]`: ASCII `"altana,upswing_brlrail,celo_xxxxxxxxxxxx"` (40 bytes → `0x28`) + `0x00` + `0x80218021802180218021802180218021`.
- **Mandatory Startup Assertion (Prevents Silent Uncredited Txs):**
  Loops House derives your assigned hackathon code from your public GitHub `owner/repo` slug (`"celo_" + sha256(slug).slice(0, 12)`). Assert at boot:
  ```ts
  import { codeFromRepo, verifyTx } from "@celo/attribution-tags";

  const ASSIGNED_CODE = process.env.CELO_ATTRIBUTION_CODE!; // issued on Loops House enrollment
  const REPO_SLUG = process.env.GITHUB_REPO_SLUG!;          // e.g. "upswing-labs/upswing-brl-rail"
  if (codeFromRepo(REPO_SLUG) !== ASSIGNED_CODE) {
    throw new Error(`Attribution code mismatch: expected ${codeFromRepo(REPO_SLUG)}, got ${ASSIGNED_CODE}`);
  }
  ```
- **How Tagging Works Across All 3 Transaction Paths (ZERO Double-Tagging!):**
  1. **Altana Smart Wallet `client.execute()` (Primary — Textile swaps, approvals, `wBRL` payouts):**  
     Pass `appCode: ["upswing_brlrail", ASSIGNED_CODE]` to `createClient({ chains: [CELO], appCode: [...] })`. Altana's `tagCalls()` automatically appends ONE Schema 0 suffix containing `["altana", "upswing_brlrail", ASSIGNED_CODE]` to the last call with data in the intent (~700 gas).  
     - **CRITICAL:** Do **NOT** pass `includeAttribution: true` to Textile FX AND do **NOT** manually concatenate `toDataSuffix()` onto `transactions.swap.data` before passing to Altana — ERC-8021 indexers only parse the final marker!
     - **Verified Compatible with Celo Indexer:** `@celo/attribution-tags@0.7.0` (`BUILDERS.md`) natively decodes Altana's EIP-7702 `Orchestrator.execute` relayed intents via `verifyTx({ client, hash })` and `verifyIntents({ client, hash })`, returning `{ codes: ["altana", "upswing_brlrail", "celo_..."], schemaId: 0, sender: walletAddress }`!
  2. **Direct EOA Transactions (if any, e.g. standalone `giveFeedback` or fallback):**  
     Attach `.extend(withAttribution(["upswing_brlrail", ASSIGNED_CODE]))` on the viem `walletClient`.
  3. **x402 Seller Settlements (`api.x402.celo.org`):**  
     Celo's hosted facilitator does **NOT** yet emit Schema 2 tags (`x402-rs#99` pending). Therefore:
     - Register our Worker's `PayTo` address on Loops House **at enrollment** (official credit path for x402 sellers!).
     - Also emit `extensions["builder-code"]: { info: { a: ASSIGNED_CODE } }` in our HTTP 402 response so it is automatically picked up the moment `x402-rs#99` ships.
- **Post-Broadcast Self-Audit Gate:** After EVERY mainnet transaction, call `verifyTx({ client: celoPublicClient, hash })` and verify `result?.codes.includes(ASSIGNED_CODE)` before logging the tx as complete.

---

### 5.3 Celo Native `x402` Facilitator & Public Cloudflare Worker (`upswing-brlrail.upswing-labs.workers.dev`)

- **Dashboard (Human 1-Time Setup):** `https://x402.celo.org` → connect wallet → **Create API key** → **MUST click Sign in with GitHub** (grants **`100` free mainnet credits**!) → store `x402_...` in Cloudflare Workers secret: `npx wrangler secret put X402_API_KEY`.
- **Live Mainnet Facilitator API:** `https://api.x402.celo.org` (**NEVER** point code at `x402.celo.org`, which is an HTML SPA!)
  - `GET /supported` (open)
  - `POST /verify` (send `X-API-Key` server-side for dedicated 60 req/min bucket; never charges credits)
  - `POST /settle` (**requires `X-API-Key`**; returns `401` without it; settles in ~1.6s p50, sponsor pays gas, returns `txHash` + `extra.blockNumber`)
- **Framework:** `hono` + `@x402/hono@2.32.0` + `@x402/core@2.32.0` + `@x402/evm@2.32.0` + `@x402/extensions@2.32.0` running on Cloudflare Workers (`compatibility_flags: ["nodejs_compat"]`, identical to our proven `upswing-solsignal` & `upswing-br-landing` workers!).

#### Exact Multi-Asset Paid Route Config (USD₮ + USDC + USA₮ + Ripio wBRL!)

```ts
import { Hono } from "hono";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { HTTPFacilitatorClient, type RoutesConfig } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { bazaarResourceServerExtension, declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { getAddress } from "viem";

const CELO_MAINNET = "eip155:42220" as const;

export const CELO_X402_ASSETS = {
  USDT: {
    address: getAddress("0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e"),
    decimals: 6,
    extra: { name: "Tether USD", version: "1", assetTransferMethod: "eip3009" },
  },
  USDC: {
    address: getAddress("0xcebA9300f2b948710d2653dD7B07f33A8B32118C"),
    decimals: 6,
    extra: { name: "USDC", version: "2", assetTransferMethod: "eip3009" },
  },
  USAT: {
    address: getAddress("0xD2ab3C9A02DBBAB236BfEC45D1d755DF4267F771"),
    decimals: 6,
    extra: { name: "Tether America USD", version: "1", assetTransferMethod: "eip3009" },
  },
  WBRL: {
    address: getAddress("0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0"),
    decimals: 18,
    // EXACT onchain EIP-712 name is Spanish "Real Brasileño", NOT "wBRL"!
    extra: { name: "Real Brasileño", version: "1", assetTransferMethod: "permit2" },
  },
} as const;

export function buildRoutes(payToRaw: string, assignedCode: string): RoutesConfig {
  const payTo = getAddress(payToRaw);

  return {
    // Route 1: $0.005 USDt / USDC / USAt OR 0.03 wBRL — Live BRL Corridor Quote, Spread & Slippage Intelligence
    "GET /api/v1/brl-signal": {
      accepts: [
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "5000", asset: CELO_X402_ASSETS.USDT.address, extra: CELO_X402_ASSETS.USDT.extra } },
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "5000", asset: CELO_X402_ASSETS.USDC.address, extra: CELO_X402_ASSETS.USDC.extra } },
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "5000", asset: CELO_X402_ASSETS.USAT.address, extra: CELO_X402_ASSETS.USAT.extra } },
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "30000000000000000", asset: CELO_X402_ASSETS.WBRL.address, extra: CELO_X402_ASSETS.WBRL.extra } },
      ],
      description: "Live Celo USDt<->wBRL FX quote ladder from Textile FX vs commercial USD/BRL benchmark, spread bps, Ripio PIX off-ramp net BRL calculator, and Altana session safety parameters (30s cache).",
      mimeType: "application/json",
      extensions: {
        ...declareDiscoveryExtension({
          input: { amountUsd: "100", direction: "USDT_TO_WBRL" },
          inputSchema: {
            properties: {
              amountUsd: { type: "string", description: "Notional USD amount (e.g. '100', min '1')" },
              direction: { type: "string", enum: ["USDT_TO_WBRL", "WBRL_TO_USDT"] },
            },
            required: ["amountUsd"],
          },
          output: {
            example: {
              corridor: "USDT_TO_WBRL",
              chainId: 42220,
              textileRateBrlPerUsd: 5.7639,
              commercialBenchmarkBrlPerUsd: 5.7800,
              spreadBps: 27.8,
              minSwapUsd: 1.0,
              maxInstantDepthUsd: 7139.8,
              estimatedNetWbrl: "576.39",
              ripioOfframpUrl: "https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=576&address=0x...",
              recommendedAction: "EXECUTE_NOW",
            },
          },
        }),
        // MANDATORY for gasless wBRL Permit2 payments! Without this key, fresh payers get 412 permit2_allowance_required!
        eip2612GasSponsoring: {
          info: { description: "The facilitator sponsors the EIP-2612 permit to Permit2.", version: "1" },
        },
        // Future-proof ERC-8021 Schema 2 builder-code declaration for x402-rs#99
        "builder-code": {
          info: { a: assignedCode },
        },
      },
    },

    // Route 2: $0.01 USDt / 0.06 wBRL — Brazilian Remittance & Altana Spend-Guard Audit Plan
    "POST /api/v1/remittance-plan": {
      accepts: [
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "10000", asset: CELO_X402_ASSETS.USDT.address, extra: CELO_X402_ASSETS.USDT.extra } },
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "10000", asset: CELO_X402_ASSETS.USDC.address, extra: CELO_X402_ASSETS.USDC.extra } },
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "10000", asset: CELO_X402_ASSETS.USAT.address, extra: CELO_X402_ASSETS.USAT.extra } },
        { scheme: "exact", network: CELO_MAINNET, payTo, price: { amount: "60000000000000000", asset: CELO_X402_ASSETS.WBRL.address, extra: CELO_X402_ASSETS.WBRL.extra } },
      ],
      description: "Computes an execution-ready Celo USDt->wBRL Textile FX swap plan, compares against traditional wire/PIX fees (Wise/Remessa Online 1.8%-4.5% vs Textile ~0.02%+spread), and outputs a ready-to-grant Altana SessionPermissions JSON.",
      mimeType: "application/json",
      extensions: {
        ...declareDiscoveryExtension({
          input: { amountUsd: "50", recipientAddress: "0x...", maxSlippageBps: 75 },
          bodyType: "json",
          inputSchema: {
            properties: {
              amountUsd: { type: "string" },
              recipientAddress: { type: "string" },
              maxSlippageBps: { type: "number" },
            },
            required: ["amountUsd", "recipientAddress"],
          },
          output: { example: { netWbrl: "288.19", estimatedSavingsBrl: "11.40", altanaSessionPolicy: {} } },
        }),
        eip2612GasSponsoring: {
          info: { description: "The facilitator sponsors the EIP-2612 permit to Permit2.", version: "1" },
        },
        "builder-code": {
          info: { a: assignedCode },
        },
      },
    },
  };
}
```

#### Free Endpoints on the Same Worker (For Discovery, Judges & Dashboard)
- `GET /` — Obsidian Dark live telemetry HUD showing: ERC-8004 ID + `8004scan.io` link, Altana Wallet + `explorer.altana.network` KeyStore live `isValidKey` badge, live Textile `USD₮ ↔ wBRL` rate, live `usebuy.ai` calls log, recent Celoscan tx hashes, and one-click `npx @celo/buy quote` copy command.
- `GET /health` — JSON liveness + configured facilitator & asset checksums.
- `GET /.well-known/agent-registration.json` — ERC-8004 registration manifest.
- `GET /.well-known/agent-card.json` — A2A v0.3.0 card.
- `POST /mcp` — Read-only MCP discovery server (`get_brl_corridor_preview`, `verify_altana_session_status`, `get_x402_pricing`).
- `GET /icon.svg` — Clean vector logo for `8004scan.io` and `agent402.tools`.

> **Seller Error-Handling Rule (from Celo x402 docs):** If upstream Textile `/v2/rfq/preview` fails, return **HTTP `502`**, NEVER `200 { error }` — the `@x402/hono` middleware settles payment ONLY when the handler responds `< 400`, protecting buyers from paying for upstream errors.

---

### 5.4 Textile FX v2 RFQ Integration (`USD₮ ↔ Ripio wBRL` on Celo Mainnet)

- **Base URL:** `https://api.textilecredit.com/v2` (public rates feed at `https://api.textilecredit.com/tickers` and `/pairs` — no `/v2` prefix on `/tickers`!).
- **Live Verified Corridor Parameters (`GET /v2/rfq/levels?chainId=42220`):**
  - **`USD₮ → wBRL`:** `minSellAmount = "1000000"` (`1.00 USD₮`, 6 dec) · `maxSellAmount ≈ 7,139.80 USD₮` · live rate `~5.76395 wBRL / USD₮` · taker fee `0.02%` (`2 bps`, folded into `takerPays`).
  - **`wBRL → USD₮`:** `minSellAmount = "5765100000000000000"` (`5.7651 wBRL`, 18 dec) · `maxSellAmount ≈ 67.50 wBRL`.
  - **Minimum Swap Rule:** Always enforce `sellAmount >= 1_050_000n` (`1.05 USD₮`) for forward jobs (or `1_000_000n` exact if one-way payout to external Brazilian freelancer, since the freelancer receives `~5.76 wBRL` and holds/off-ramps it rather than swapping back!).

#### Authentication Choice (CRITICAL for Altana Non-Custodial Separation!)
- **Option A — Free Self-Serve Textile Partner API Key (`tx_live_...`, RECOMMENDED):**
  - Connect wallet once at `https://app.textilecredit.com` → Profile → **API keys** (`$0.00`, instant).
  - Send `Authorization: Bearer ${TEXTILE_API_KEY}` and **OMIT `takerProof`**, and **LEAVE `includeAttribution` OFF (`false`/omitted)** per Loops House FAQ so our Altana ERC-8021 tag is the sole attribution suffix!
  - **Why this wins architecturally:** Because Textile's keyless `takerProof` calls `wallet.isValidSignature()` with `msg.sender = address(0)`, an Altana *session key* cannot pass ERC-1271 for `takerProof` without the admin key online. Using a free `tx_live_...` API key keeps the **admin key 100% offline** while the autonomous agent runs strictly with its scoped Altana session key!
- **Option B — Keyless `takerProof` Fallback (if operating without Textile API key):**
  - Admin key signs EIP-712 `TakerControl` (`domain: { name: "Textile Taker Control", version: "1", chainId: 42220 }`) once every ~12 hours (binding a 12h IP-scoped grant), or via Altana `signOrderTypedData` from admin signer.

#### Exact Swap Execution Sequence (Atomic Altana Session Batch!)
1. **Indicative Pre-Flight (Free, No Quota):**
   - `GET https://api.textilecredit.com/v2/rfq/levels?chainId=42220` → verify `sellAmount >= minSellAmount` and `sellAmount <= maxSellAmount`.
   - `POST https://api.textilecredit.com/v2/rfq/preview` → verify indicative rate vs commercial USD/BRL benchmark (`spreadBps <= MAX_SPREAD_BPS`, default `150 bps`).
2. **Firm Quote Request (75s HTTP Timeout!):**
   - `POST https://api.textilecredit.com/v2/rfq/request` (`AbortSignal.timeout(75_000)` — cold corridor preflight can hold up to 70s!):
     ```json
     {
       "chainId": 42220,
       "sellToken": "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
       "buyToken": "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0",
       "sellAmount": "1100000",
       "taker": "0xOurAltanaSmartWallet"
     }
     ```
   - Branch on `data.status` (**NOT** HTTP status — `no_quote` returns HTTP `200`!).
   - Persist `rfqId` and `claimToken` immediately (returned once only!).
   - Inspect `quote.reactor` (may be `LimitOrderReactor` `0xa9AA...` OR `VaultOrderExecutor` `0x01b0...`!) and verify it is inside our allowlisted contract set, and `BigInt(quote.takerPays) <= MAX_PER_TX_USDT`, and `Date.now() < Date.parse(quote.expiresAt) - 5_000`.
3. **Atomic Altana Session Execution (`approve(0)? + approve(takerPays) + swap + optional wBRL payout`):**
   - Read current `USDT.allowance(walletAddress, spender)` (where `spender = transactions.approval.to === sellToken ? decodedSpender : quote.reactor`).
   - **USDT Non-Zero Allowance Reset Rule:** If `allowance > 0n && allowance < BigInt(quote.takerPays)`, prepend `approve(spender, 0n)` before `transactions.approval`!
   - **ALWAYS execute `transactions.swap` verbatim** (never reconstruct from `encodedOrder` — multi-maker bundles require `executeBatch`!).
   - Execute atomically in ONE Altana `client.execute({ session, calls })` call! Because all calls run inside one EIP-7702 intent in a single 1-second Celo block:
     - Approval is guaranteed to precede swap (`executeBatch` never reverts from race).
     - `expiresAt` (60s TTL) is never blown waiting for separate approval confirmation.
     - Altana's `tagCalls()` appends our ERC-8021 suffix `["altana", "upswing_brlrail", CELO_ASSIGNED_CODE]` to the final call in the batch!
4. **Reconcile & Verify Attribution:**
   - `POST https://api.textilecredit.com/v2/rfq/${rfqId}/submit` with `{ txHash }` (and `X-Rfq-Claim: ${claimToken}` if keyless).
   - Poll `GET /v2/rfq/${rfqId}` until `status === "filled"`.
   - Call `verifyTx({ client: celoPublicClient, hash: txHash })` → assert `codes` includes `CELO_ASSIGNED_CODE`!
5. **External Local-Currency Payout (`wBRL` → Brazilian Recipient):**
   - Send `wBRL.transfer(externalRecipient, netWbrlAmount)` via Altana `client.execute({ session, calls: [...] })` (or bundle right after `transactions.swap` using exact `quote.buyAmount`!).
   - Generate Ripio PIX off-ramp link for the recipient:  
     `https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=${wholeWbrl}&address=${externalRecipient}`

---

### 5.5 Altana Smart Agentic Wallet — Onchain SURVIVOR-OS Zero-Ruin Spend Guard

We map SURVIVOR-OS's local `config/policy.json` invariants directly to **onchain-enforced** Altana Smart Agentic Wallet primitives:

| SURVIVOR-OS Invariant (`config/policy.json`) | Onchain Altana Enforcement Mechanism | Exact Celo Mainnet Value |
|---|---|---|
| `hot_wallet_cap_usd` / Daily Spend Cap | `permissions.spend[]` (enforced by EIP-7702 account + `fetchWithX402` SDK v1.2.0!) | `USD₮`: `5_000_000n` (`5.00 USD₮`/day, includes relay fee headroom); `wBRL`: `30_000_000_000_000_000_000n` (`30 wBRL`/day); `CELO`: `500_000_000_000_000_000n` (`0.50 CELO`/day gas headroom) |
| `allowlisted_platforms` / Strict Target Scope | `permissions.calls[]` (reverts at validation if agent calls ANY other contract/method!) | Only `USD₮` (`approve`, `transfer`), `wBRL` (`approve`, `transfer`), `Textile LimitOrderReactor`, `Textile VaultOrderExecutor` |
| Time-Bounded Exposure | `expiry` (Unix epoch seconds — automatic expiry, zero tx needed) | `Math.floor(Date.now() / 1000) + 7 * 86400` (7-day rolling window, or 24h for tight demo) |
| `HALT` Mode / Emergency Kill-Switch | `client.revokeSession({ wallet, signer: admin, session })` | **1 atomic onchain tx** revoking key on both EIP-7702 account AND KeyStore `0x83b3...d27c` (monotonic — irreversible!) |
| Admin / Agent Custody Split | Admin key stays offline (`owner-cli`); Agent runtime receives ONLY `serializeSession()` + `SESSION_PRIVATE_KEY` | Agent can NEVER raise limits, add contracts, transfer ERC-8004 NFT, or bypass revocation |

#### Code-Ready Altana Setup, Grant, Persist, Execute & Revoke Flow (`@altananetwork/sdk@1.2.0`)

```ts
import {
  createClient,
  CELO,
  signerFromPrivateKey,
  serializeSession,
  deserializeSession,
  parseAttribution,
  AltanaError,
} from "@altananetwork/sdk";
import { encodeFunctionData, erc20Abi, type Address, type Hex } from "viem";
import { generatePrivateKey } from "viem/accounts";

const USDT: Address = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e"; // 6 decimals
const WBRL: Address = "0xD76f5Faf6888e24D9F04Bf92a0c8B921FE4390e0"; // 18 decimals
const TEXTILE_REACTOR: Address = "0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3";
const TEXTILE_VAULT_EXECUTOR: Address = "0x01b006d5c687bde182aa36F542f1f014144742e2";

const ASSIGNED_CODE = process.env.CELO_ATTRIBUTION_CODE!; // e.g. "celo_xxxxxxxxxxxx"

// 1. Initialize client with ERC-8021 attribution + custom ERC-8004 auto-identity
export const altana = createClient({
  chains: [CELO],
  appCode: ["upswing_brlrail", ASSIGNED_CODE],
  agentIdentity: {
    name: "Upswing BRL-Rail Agent",
    description: "Non-custodial Celo USDt<->wBRL cross-border remittance & FX signal agent with Altana Zero-Ruin spend caps.",
    image: "https://upswing-brlrail.upswing-labs.workers.dev/icon.svg",
    endpoint: "https://upswing-brlrail.upswing-labs.workers.dev",
  },
});

// 2. Owner-only provisioning (run once locally, NEVER deploy admin key to agent/edge!)
export async function provisionAgentSession(adminPrivateKey: Hex) {
  const admin = signerFromPrivateKey(adminPrivateKey);
  const wallet = await altana.createWallet({ signer: admin });

  // Generate persistable session key (NEVER omit sessionSigner, or key dies with process!)
  const sessionPrivateKey = generatePrivateKey();
  const sessionSigner = signerFromPrivateKey(sessionPrivateKey);

  const permissions = {
    calls: [
      { to: USDT, signature: "approve(address,uint256)" },
      { to: USDT, signature: "transfer(address,uint256)" },
      { to: WBRL, signature: "approve(address,uint256)" },
      { to: WBRL, signature: "transfer(address,uint256)" },
      { to: TEXTILE_REACTOR },        // covers execute & executeBatch
      { to: TEXTILE_VAULT_EXECUTOR }, // covers Operator Vault fill()
    ],
    spend: [
      { token: USDT, limit: 5_000_000n, period: "day" as const },              // 5.00 USDt/day (6 dec, incl. x402 + relay fee!)
      { token: WBRL, limit: 30_000_000_000_000_000_000n, period: "day" as const }, // 30 wBRL/day (18 dec)
      { limit: 500_000_000_000_000_000n, period: "day" as const },             // 0.50 CELO/day native gas headroom
    ],
  };

  // Pre-flight cost check (returns exact CELO needed for KeyStore registration + relay fee)
  const quote = await altana.quoteGrantSession({
    wallet,
    signer: admin,
    sessionSigner,
    permissions,
    expiry: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    register: true,      // Required for KeyStore Explorer & Altana XP!
    x402Tokens: [USDT],  // Approves USDT to Permit2 + sets USDT & Permit2 as ERC-1271 checkers!
    feeToken: [USDT],    // Allows relay fees to be paid in USDt (KeyStore reg fee still requires CELO!)
  });
  console.log("Grant cost breakdown:", quote.balances);

  const session = await altana.grantSession({
    wallet,
    signer: admin,
    sessionSigner,
    permissions,
    expiry: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    register: true,
    x402Tokens: [USDT],
    feeToken: [USDT],
  });

  // Persist separately: serialized metadata (safe JSON) vs session private key (secret store)
  return {
    walletAddress: wallet.address,
    grantTxHash: session.transactionHash,
    keyId: session.keyId,
    serializedSession: serializeSession(session), // store in state/session.json
    sessionPrivateKey,                            // store ONLY in secrets/session.key
  };
}

// 3. Autonomous agent execution (loads ONLY serializedSession + sessionPrivateKey)
export async function executeAtomicSwapAndPayout(
  serializedSession: ReturnType<typeof serializeSession>,
  sessionPrivateKey: Hex,
  calls: { to: Address; data: Hex; value: bigint }[]
) {
  const session = deserializeSession(serializedSession, signerFromPrivateKey(sessionPrivateKey));
  const res = await altana.execute({
    session,
    calls,
    feeToken: [USDT], // relay fee paid from USDt cap (fallback CELO)
  });
  if (res.status !== "CONFIRMED") {
    // Remember: execute() returns FAILED instead of throwing!
    throw new Error(`Altana execute failed: status=${res.status}, code=${res.statusCode}, callsId=${res.callsId}`);
  }
  return res;
}

// 4. Mandatory Track 2 Demo: Kill-Switch Revocation + Verification that Agent is STOPPED!
export async function demonstrateKillSwitchRevocation(
  adminPrivateKey: Hex,
  serializedSession: ReturnType<typeof serializeSession>,
  sessionPrivateKey: Hex,
  dummyTarget: Address
) {
  const admin = signerFromPrivateKey(adminPrivateKey);
  const wallet = await altana.createWallet({ signer: admin });
  const session = deserializeSession(serializedSession, signerFromPrivateKey(sessionPrivateKey));

  // Step A: Owner revokes session in ONE onchain transaction (account + KeyStore 0x83b3...d27c)
  const revokeRes = await altana.revokeSession({ wallet, signer: admin, session });

  // Step B: Agent attempts to execute a transfer AFTER revocation -> MUST BE STOPPED!
  const postRevokeAttempt = await altana.execute({
    session,
    calls: [{
      to: USDT,
      data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [dummyTarget, 1000n] }),
      value: 0n,
    }],
  });
  // Expected: postRevokeAttempt.status === "FAILED" (relay validation reject 300-499, nothing leaves wallet!)
  return { revokeTxHash: revokeRes.transactionHash, postRevokeStatus: postRevokeAttempt.status, statusCode: postRevokeAttempt.statusCode };
}
```

#### Altana XP & 5,000 XP Product Review Playbook (`xp.altana.network`)
- **Onchain XP Quests (automatic from KeyStore `0x83b3...d27c` `KeyRegistered` events, zero claim step!):**
  - Activate Smart Agentic Wallet (`isRoot = true`) + Grant First Session (`isRoot = false`) = **`3,000 XP`** (`500` create + `1,000` activate + `1,500` first session).
  - Grant second session (e.g., fresh session granted right after demonstrating the mandatory kill-switch revocation!) = **`+300 XP`**.
- **5,000 XP Product Review (Up to 10 selected, 1 per team — stackable with `$750 + 25k XP` 1st place!):**
  1. Complete mainnet Altana wallet setup + onchain session key + live tx + revoke tx on Celo Mainnet (`42220`).
  2. Join Altana Telegram (`https://t.me/+8nOYcIdypZliYjVh`) and post in **`SDK - Bug Report`** (`https://t.me/c/4417581467/15`) containing:
     - Exact `@altananetwork/sdk@1.2.0` test matrix on Celo Mainnet (`42220`)
     - Concrete, reproducible findings (e.g. (a) `getRegistrationFeeInWei() = 8.5676 CELO` / `17.135 CELO` first-grant gap vs Celo's `0.25 CELO` faucet + `quoteGrantSession` guidance, (b) `fetchWithX402` ERC-1271 interoperability testing against `gateway.usebuy.ai` and `api.x402.celo.org` for `USD₮` EIP-3009 and `wBRL` `permit2` + `eip2612GasSponsoring`, and (c) exact reproduction steps + Celo Mainnet tx hashes from our Altana wallet).
  3. Altana's Telegram bot auto-files a GitHub issue in `altananetwork` repo → **paste the GitHub issue link AND our Altana KeyStore wallet address into our Loops House submission!**

---

### 5.6 `usebuy.ai` Paid Agent Calls (`@celo/buy@0.8.8` + Altana `fetchWithX402`)

Per the official Loops House FAQ: *"Paying for services on `buy` is optional, and paid calls on `buy` from your agent count in your favour as real use in every track."*

#### Verified Live Cheapest `usebuy.ai` Endpoints Accepting `USD₮` on Celo Mainnet (`42220`)
Queried live from `GET https://gateway.usebuy.ai/v1/catalog` and live dry-run `402` header probe:

| Capability ID | Endpoint | Price (USD₮, 6 dec) | Atomic `USD₮` | How Upswing BRL-Rail Uses It (Real Job Value!) |
|---|---|---:|---:|---|
| `x.posts.search` *(live-verified 402!)* | `POST https://gateway.usebuy.ai/v1/social/x/posts/search` | **`$0.0050`** | `"5000"` | Live FX / Brazil macro / Ripio `wBRL` / Celo liquidity anomaly check right before signing a remittance swap! (`{"query": "(BRL OR wBRL OR celo) -is:retweet", "type": "latest"}`) |
| `browser.sessions.create` | `POST https://gateway.usebuy.ai/v1/browser/sessions` (`durationMinutes: 1`) | **`$0.003606`** | `"3606"` | Live browser verification of Brazilian central bank PTAX / Ripio BRL off-ramp status |
| `monid.tiktok.apify.apidojo-tiktok-profile-scraper` | `POST .../apify-apidojo-tiktok-profile-scraper` (`maxResults: 1`) | **`$0.0036`** | `"3600"` | Creator handle verification before releasing Brazilian creator milestone payout |
| `monid.reddit.apify.practicaltools-apify-reddit-api` | `POST .../apify-practicaltools-apify-reddit-api` (`maxResults: 1`) | **`$0.0070`** | `"7000"` | Community sentiment / remittance rail outage check |

#### Dual Execution Path (Altana Primary + `@celo/buy` Verified Fallback)
1. **Primary (Track 2 Showcase — Inside Altana Spend Cap):**
   ```ts
   // Paid directly from Altana Smart Agentic Wallet session key inside the USDt daily cap!
   const res = await altana.fetchWithX402({
     session,
     url: "https://gateway.usebuy.ai/v1/social/x/posts/search",
     chainId: 42220,
     preferRail: "eip3009", // Celo USDT verified ERC-1271 capable (0xcf092995)!
     init: {
       method: "POST",
       headers: { "content-type": "application/json" },
       body: JSON.stringify({ query: "celo OR wBRL OR USD BRL", type: "latest" }),
     },
   });
   ```
   - **Gotcha to test & document:** While Celo Mainnet `USD₮` itself supports ERC-1271 (`0xcf092995`), `gateway.usebuy.ai`'s upstream x402 verifier may validate signatures via `ecrecover` (EOA-only) or ERC-1271. Test with 1 live `$0.005` call:
     - If `200 OK`: Massive win — our Altana Smart Wallet directly paid `usebuy.ai` inside its session spend cap!
     - If `402 invalid_signature`: (a) Log exact request/response as a **high-value Altana + Celo interoperability bug report** for the 5,000 XP review, AND (b) execute our `usebuy.ai` calls via `@celo/buy@0.8.8` (`npx --yes @celo/buy@0.8.8 curl --token USDT --max-amount 0.01 ...`) while demonstrating Altana `fetchWithX402` end-to-end against our own ERC-1271-aware endpoint (`@altananetwork/x402-server` / `api.x402.celo.org`)!

---

## 6. Independent User & Real Job Strategy (100% Honest, ZERO Wash-Trading)

Both target tracks weight **50% of the entire score** on real-world usage:
- **25% — Named User & Real Job Done:** *"The submission names a person or business, the job the agent does for them, and what it saves them in time or money."*
- **25% — Initial Traction with Tagged Onchain Activity:** *"Tagged transactions and x402 payments to registered PayTo addresses, from independent users, during the hackathon window. Repeat use weighs more than one-off volume. Paid calls from the agent to services on `buy` count in its favour."*

> **Strict Integrity Rules (Loops House FAQ):** An independent user MUST be a wallet **outside our team** and **NOT funded by us or our main funder**. An agent wallet with its own ERC-8004 identity registered by a **different hackathon team** ALSO explicitly counts when it pays our x402 endpoint! Liquidity pools, routers, Textile makers, and exchange wallets do NOT count. Zero arbitrage, zero self-trading.

### Dual-Loop Honest Real-Job Architecture

1. **Loop 1 — Real Brazilian Freelancer / Creator Cross-Border Payout (`USD₮ → wBRL` via Textile FX + Altana Guardrails):**
   - **Named User & Real Job:** Partner with a real, named Brazilian independent creator/freelancer or small digital studio (e.g., an independent Brazilian developer, designer, or Portuguese-speaking reviewer who agrees to be named in the submission) who bills an international micro-deliverable / consulting check-in in USD (`$2–$10`) but pays everyday Brazilian bills in BRL via PIX.
   - **Why It Beats Legacy Rails (Concrete Math for Judges):**
     - Traditional PayPal / SWIFT / Wise / Remessa Online on a `$5–$50` cross-border freelancer payout loses **4.5%–12%** (`$1.50–$6.00` fixed fee + FX spread + `1.1%` IOF + 1–2 business days wait).
     - **Upswing BRL-Rail on Celo:** `0.02%` (`2 bps`) Textile fee + `~0.25%` RFQ spread + `< $0.002` Celo gas + **~2 seconds** atomic settlement into Ripio `wBRL` → instant 1:1 BRL off-ramp to PIX via Ripio (`ramp.ripio.com`).
     - **Zero-Ruin Safety:** Unlike giving a freelancer-payout bot a raw EOA private key (where a prompt injection drains the entire client treasury), the client grants an **Altana session key** capped at e.g. `$5 USD₮/day`, allowlisted strictly to `USD₮`, `wBRL`, and Textile's Reactor, expiring automatically after the milestone window, and revocable in 1 tx.
   - **Repeat-Use Cadence:** Structure the real freelance job into **3 small real milestone payouts** across different days (e.g., Dec 1, Dec 3, Dec 5) rather than 1 lump sum — *"Repeat use weighs more than one-off volume!"*

2. **Loop 2 — Open Public x402 BRL-FX Signal & Remittance-Audit API for Other ERC-8004 Agents (`https://upswing-brlrail.upswing-labs.workers.dev`):**
   - **Why Other Hackathon Teams Will Actually Call & Pay It:** Dozens of teams in *Stablecoin Corridors*, *Agent Vault*, and *Altana* tracks need real-time BRL/USD FX spread checks, Ripio `wBRL` depth verification, or an ultra-cheap (`$0.005 USD₮` / `0.03 wBRL`) live Celo Mainnet x402 endpoint to test and prove their own agents' x402 payment flows!
   - **Organic Discovery Funnel (Zero Spam, 100% Ecosystem Utility):**
     1. Register `https://upswing-brlrail.upswing-labs.workers.dev` on **`agent402.tools/celo`** (`POST https://agent402.tools/api/index/register`).
     2. Auto-index on **`8004scan.io`** via ERC-8004 `agentURI` with `x402Support: true` + `services` array.
     3. Submit listing request to **`celo-org/buy-skill`** (`list-your-service.yml` issue template).
     4. Post a clean, helpful builder note in **`t.me/celoagenthackathons`** and on X (tagging `@Celo`, `@CeloDevs`) sharing our live `$0.005 USD₮` / `0.03 wBRL` `GET /api/v1/brl-signal` endpoint + ready-to-run `npx @celo/buy quote` one-liner for fellow builders testing x402 & `wBRL` Permit2 payments!
     5. Every call from another team's ERC-8004 agent or independent builder counts directly toward our registered `PayTo` traction AND grows organic mainnet balance!

---

## 7. Concrete Repository & Directory Structure

Target public GitHub repo (new clean repo created during hackathon window: `https://github.com/Upswing-Labs/celo-brl-rail-agent`):

```text
products/celo_brl_rail_agent/
├── ARCHITECTURE_BLUEPRINT.md        # This specification
├── README.md                        # Judge-first 5-minute reproduction guide + live mainnet tx proofs
├── package.json                     # Workspace scripts (worker, agent, test, verify-tags)
├── worker/                          # $0 Cloudflare Worker (upswing-brlrail.upswing-labs.workers.dev)
│   ├── wrangler.jsonc               # Free Tier, nodejs_compat, ZERO private keys (only X402_API_KEY secret)
│   ├── package.json                 # hono, @x402/hono, @x402/core, @x402/evm, @x402/extensions, viem
│   └── src/
│       ├── index.ts                 # Hono app: /, /health, /.well-known/*, /mcp, /api/v1/brl-signal, /api/v1/remittance-plan
│       ├── x402.ts                  # Celo facilitator client + multi-asset USDt/USDC/USAt/wBRL routes + eip2612GasSponsoring
│       ├── textile_feed.ts          # Cached (30s) Textile /v2/rfq/levels + /v2/rfq/preview + commercial USD/BRL benchmark
│       ├── altana_reader.ts         # Read-only Celo RPC KeyStore isValidKey() + ERC-8004 status badge
│       └── ui.ts                    # Obsidian Dark live status & demo HUD
├── agent/                           # Local Node 22 Autonomous Agent + Owner CLI (Strict Custody Split)
│   ├── package.json                 # @altananetwork/sdk@^1.2.0, @celo/attribution-tags@^0.7.0, viem
│   └── src/
│       ├── config.ts                # Verified Celo Mainnet addresses + startup codeFromRepo() assertion
│       ├── owner_setup.ts           # Owner-only: createWallet, quoteGrantSession, grantSession, update ERC-8004 URI
│       ├── owner_revoke.ts          # Owner-only Kill-Switch: revokeSession + post-revoke blocked-execution proof
│       ├── textile_rfq.ts           # Textile v2 RFQ client (levels -> preview -> request -> atomic approve+swap -> submit)
│       ├── buy_intel.ts             # usebuy.ai x402 client (Altana fetchWithX402 primary + @celo/buy CLI fallback)
│       ├── run_remittance_job.ts    # End-to-end job: buy intel -> Textile USDt->wBRL -> external wBRL payout -> verifyTx()
│       └── verify_audit.ts          # Post-tx ERC-8021 verifyTx() + Altana KeyStore isValidKey() + Celoscan receipt generator
└── tests/
    ├── worker.test.mjs              # Unit tests: 402 headers, wBRL domain "Real Brasileño", eip2612GasSponsoring, 502 no-settle
    └── agent.test.mjs               # Unit tests: ERC-8021 suffix round-trip, USDT approve(0) reset, round-trip min floor guard
```

---

## 8. Execution Timeline & Pre-Submission Verification Checklist

| Date (2026) | Milestone | Gate / Verification |
|---|---|---|
| **Nov 26–27** | 1. Create public GitHub repo & enroll on `loops.house/agents-open-for-business` (capture assigned `celo_...` attribution tag + register `PayTo` address!).<br>2. Claim free faucets (`PM2M4C` `0.25 CELO`, `QXO4ND` `0.10 USD₮`).<br>3. Create GitHub-linked `X402_API_KEY` at `x402.celo.org` (100 free mainnet credits).<br>4. Build & deploy Cloudflare Worker `upswing-brlrail.upswing-labs.workers.dev` + register on `agent402.tools`. | `npx @celo/buy quote https://upswing-brlrail.upswing-labs.workers.dev/api/v1/brl-signal --token USDT` returns `payable: yes`! |
| **Nov 28–30** | 1. Build `agent/` modules (`owner_setup.ts`, `textile_rfq.ts`, `buy_intel.ts`, `run_remittance_job.ts`, `owner_revoke.ts`).<br>2. Execute first real `usebuy.ai` paid calls (`$0.005 USD₮`).<br>3. Resolve `$2.10` mainnet working capital (Path 1A x402 revenue / Path 1B user-funded / Path 1C Altana Telegram inquiry or human gate). | All unit tests pass; `codeFromRepo()` matches assigned code; `usebuy.ai` settlement tx confirmed on Celoscan. |
| **Dec 1** | Attend **Stablecoin Corridors livestream (14:00 GMT)** + activate Altana Smart Agentic Wallet on Celo Mainnet (`grantSession` with `register: true`, spend cap + allowlist + expiry) + bind ERC-8004 URI (`8004scan.io`). | `explorer.altana.network` shows live KeyStore session; `8004scan.io` shows `Upswing BRL-Rail Agent` with `x402Support: true`; `xp.altana.network` shows `3,000 XP`. |
| **Dec 2–3** | 1. Run real Milestone 1 & 2 Brazilian freelancer `USD₮ → wBRL` Textile FX conversion + external `wBRL` payout.<br>2. Execute **Kill-Switch Demo**: `revokeSession()` tx + confirmed failed/blocked post-revoke agent attempt → grant fresh session (`+300 XP`).<br>3. Post reproducible **Altana Product Review** in Telegram `SDK - Bug Report` (`5,000 XP`). | Every tx verified via `@celo/attribution-tags` `verifyTx()` returning our assigned `celo_...` code! |
| **Dec 4** | **AskBots Review Round 2** auto-opens GitHub issue on our repo → immediately fix every flagged item before Dec 6! | Zero unresolved AskBots issues; Milestone 3 repeat payout complete. |
| **Dec 6** | Record crisp 2-minute demo video showing: (1) real named Brazilian user job, (2) live `usebuy.ai` paid call, (3) Textile `USD₮ → wBRL` + external payout, (4) **`revokeSession` stopping the agent live**, (5) Celoscan + `8004scan.io` + `explorer.altana.network` proofs. Follow `@Celo` & `@CeloDevs` on X. Submit on Loops House with Altana wallet address, `PayTo` address, ERC-8004 ID, and review GitHub issue link. | Submitted **≥18h before Mon 7 Dec 09:00 GMT** hard cutoff! |

---

## 9. Summary of Critical Gotchas & Failure Modes Prevented by This Blueprint

1. **`wBRL` EIP-712 Name Is Spanish (`"Real Brasileño"`):** Using `"wBRL"` fails Permit2/EIP-2612 verification on `api.x402.celo.org`.
2. **Missing `extensions.eip2612GasSponsoring` on `wBRL` Route:** Causes every fresh payer to hit `412 permit2_allowance_required` even though the facilitator advertises gas sponsoring in `/supported`.
3. **x402 Bare `"$0.01"` Shorthand Silently Prices in USDC Only:** Always pass explicit `{ amount, asset, extra: { name, version, assetTransferMethod } }` on Celo.
4. **Celo `USD₮` Fee-Currency Adapter Trap:** `0x0E2A3e05...` reports `symbol() = USD₮` with 18 decimals — NEVER use it as token address (`0x48065fbB...`, 6 decimals).
5. **Textile FX `1.00 USD₮` Hard Floor + `5.7651 wBRL` Reverse Round-Trip Trap:** `/v2/rfq/preview` returns 200 at `$0.01`, hiding the `$1.00` `/v2/rfq/request` floor; `$1.00 → 5.76395 wBRL` falls `0.00115 wBRL` short of reverse min — use `≥ 1.05 USD₮` for round-trips.
6. **Textile `VaultOrderExecutor` Allowlist Miss:** Quotes filled by Operator Vaults target `0x01b006d5...42e2` instead of `LimitOrderReactor` `0xa9AA0a64...35b3` — allowlist BOTH in Altana `permissions.calls`.
7. **Textile `USDT` Non-Zero Allowance Reset:** Always reset non-zero `USDT` allowance to `0` before approving a higher `takerPays`.
8. **Altana `KeyStoreController` `8.5676 CELO` / Key Fee (`17.135 CELO` First Grant):** Cannot be paid in stablecoin and exceeds the `0.25 CELO` faucet (`PM2M4C`) by 68× — must be resolved via Phase 1 capital strategy before mainnet Altana activation.
9. **ERC-8021 Double-Tagging Overwrite:** Leave Textile `includeAttribution` OFF (`false`) and let Altana `createClient({ appCode: ["upswing_brlrail", ASSIGNED_CODE] })` append the sole suffix; verify every tx with `@celo/attribution-tags` `verifyTx()`.
10. **Altana `execute()` Does Not Throw on Failure:** Always branch on `res.status === "CONFIRMED"` and inspect `res.statusCode`.
11. **Altana `Session` Persistence:** Never `JSON.stringify(session)` (throws on BigInt and leaks key); pass explicit `sessionSigner` and persist via `serializeSession()` + separate secret store.
12. **x402 `X402_API_KEY` GitHub Sign-In Trap:** Clicking "Skip" on `x402.celo.org` forfeits the 100 free mainnet settlement credits permanently for that key — MUST connect GitHub on first creation.
