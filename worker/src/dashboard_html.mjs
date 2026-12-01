/**
 * Upswing BRL-Rail Agent — Static SVG Brand Mark & Interactive Obsidian Dashboard HTML.
 * Extracted from worker/src/index.mjs so core x402/Textile/Self/Altana routing stays compact and auditable.
 */

export const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Upswing BRL-Rail Agent Logo">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="65%">
      <stop offset="0%" stop-color="#131D30"/>
      <stop offset="100%" stop-color="#070B14"/>
    </radialGradient>
    <clipPath id="squircle"><rect x="28" y="28" width="456" height="456" rx="90"/></clipPath>
  </defs>
  <rect width="512" height="512" fill="#090D16"/>
  <rect x="28" y="28" width="456" height="456" rx="90" fill="url(#bg)"/>
  <g clip-path="url(#squircle)" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1">
    <path d="M64 28V484M128 28V484M192 28V484M256 28V484M320 28V484M384 28V484M448 28V484"/>
    <path d="M28 64H484M28 128H484M28 192H484M28 256H484M28 320H484M28 384H484M28 448H484"/>
  </g>
  <rect x="28" y="28" width="456" height="456" rx="90" fill="none" stroke="#FCFF52" stroke-opacity="0.35" stroke-width="3"/>
  <rect x="34" y="34" width="444" height="444" rx="86" fill="none" stroke="#10B981" stroke-opacity="0.35" stroke-width="1.5"/>
  <circle cx="256" cy="256" r="151" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="1.5"/>
  <path d="M 88 201 A 176 176 0 0 1 430 232" fill="none" stroke="#FCFF52" stroke-width="11" stroke-linecap="round"/>
  <path d="M 424 311 A 176 176 0 0 1 82 280" fill="none" stroke="#10B981" stroke-width="11" stroke-linecap="round"/>
  <circle cx="88" cy="201" r="10" fill="#090D16" stroke="#FCFF52" stroke-width="4"/>
  <circle cx="430" cy="232" r="10" fill="#090D16" stroke="#FCFF52" stroke-width="4"/>
  <circle cx="424" cy="311" r="10" fill="#090D16" stroke="#10B981" stroke-width="4"/>
  <circle cx="82" cy="280" r="10" fill="#090D16" stroke="#10B981" stroke-width="4"/>
  <rect x="228" y="130" width="19" height="32" rx="7" fill="#FCFF52"/>
  <rect x="228" y="350" width="19" height="32" rx="7" fill="#10B981"/>
  <path d="M164 154h128a16 16 0 0 1 16 16v62a16 16 0 0 1-16 16H164v-28h116v-38H164z" fill="#FCFF52"/>
  <path d="M164 265h160a16 16 0 0 1 16 16v62a16 16 0 0 1-16 16H164v-28h148v-38H164z" fill="#10B981"/>
  <rect x="164" y="154" width="29" height="205" rx="10" fill="#F4F8FF"/>
  <path d="M323 214 L362 175" stroke="#FCFF52" stroke-width="14" stroke-linecap="round"/>
  <polygon points="371,166 332,166 371,205" fill="#FCFF52"/>
</svg>`;


export function renderDashboardHtml(cfg, corridor, { CONTRACTS, LIVE_MAINNET_PROOFS }) {
  const fwd = corridor.usdtToWbrl;
  const rev = corridor.wbrlToUsdt;
  const rateStr = (fwd?.effectiveRate || 5.7359).toFixed(4);
  const revRateStr = (rev?.impliedBrlPerUsd || 5.7402).toFixed(4);
  const spreadStr = (corridor.roundTripSpreadBps ?? 7.5).toFixed(2);
  const depthStr = Math.round(fwd?.maxSellHuman || 7174).toLocaleString("en-US");
  const isLive = corridor.source === "live_textile_rfq";
  const initialCorridorJson = JSON.stringify(corridor).replace(/</g, "\\u003c");
  const configJson = JSON.stringify({
    publicUrl: cfg.publicUrl,
    payTo: cfg.payTo,
    attributionTag: cfg.attributionTag,
    erc8004Registry: cfg.erc8004Registry,
    repoUrl: cfg.repoUrl,
  }).replace(/</g, "\\u003c");

  const fwdRows = (fwd?.levels || [])
    .slice(0, 6)
    .map(
      (l) =>
        `<tr><td>$${Number(l.sellHuman).toFixed(2)} USDt</td><td>R$ ${Number(l.buyHuman).toFixed(2)} wBRL</td><td class="mono accent-y">${Number(l.rate).toFixed(4)}</td></tr>`
    )
    .join("");

  const revRows = (rev?.levels || [])
    .slice(0, 6)
    .map(
      (l) =>
        `<tr><td>R$ ${Number(l.sellHuman).toFixed(2)} wBRL</td><td>$${Number(l.buyHuman).toFixed(2)} USDt</td><td class="mono accent-g">${Number(l.impliedBrlPerUsd || 0).toFixed(4)}</td></tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Upswing BRL-Rail Agent — Celo Mainnet USDt ↔ wBRL Corridor & Altana Spend Guard</title>
<link rel="icon" type="image/svg+xml" href="/icon.svg"/>
<style>
  :root{
    --bg:#090D16; --panel:#0F1624; --panel-2:#131D31; --border:rgba(255,255,255,.09);
    --text:#E8EEF8; --muted:#8FA1BC; --celo:#FCFF52; --emerald:#10B981; --danger:#F43F5E;
    --mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;
    --sans:system-ui,-apple-system,Segoe UI,Roboto,Inter,sans-serif;
  }
  *{box-sizing:border-box}
  body{
    margin:0; font-family:var(--sans); color:var(--text);
    background:radial-gradient(1200px 600px at 15% -10%, rgba(252,255,82,.08), transparent 60%),
               radial-gradient(900px 500px at 90% 0%, rgba(16,185,129,.10), transparent 55%),
               var(--bg);
    line-height:1.5;
  }
  .wrap{max-width:1200px;margin:0 auto;padding:28px 20px 64px}
  .topbar{
    display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;
    padding:16px 20px;border:1px solid var(--border);border-radius:16px;
    background:rgba(15,22,36,.85);backdrop-filter:blur(10px);margin-bottom:24px;
  }
  .brand{display:flex;align-items:center;gap:14px}
  .brand img{width:44px;height:44px;border-radius:10px;border:1px solid rgba(252,255,82,.3)}
  .brand h1{margin:0;font-size:1.15rem;letter-spacing:-.01em}
  .brand .sub{font-size:.82rem;color:var(--muted)}
  .badges{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
  .pill{
    display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;
    font-family:var(--mono);font-size:.74rem;border:1px solid var(--border);background:var(--panel-2);
    color:var(--text);text-decoration:none;
  }
  .pill.live{border-color:rgba(16,185,129,.45);color:#6EE7B7}
  .pill.celo{border-color:rgba(252,255,82,.45);color:var(--celo)}
  .dot{width:8px;height:8px;border-radius:50%;background:var(--emerald);box-shadow:0 0 10px var(--emerald)}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:22px}
  .kpi{
    background:var(--panel);border:1px solid var(--border);border-radius:14px;padding:16px 18px;
  }
  .kpi .label{font-size:.75rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
  .kpi .val{font-family:var(--mono);font-size:1.55rem;font-weight:700;margin:6px 0 4px}
  .kpi .meta{font-size:.78rem;color:var(--muted)}
  .accent-y{color:var(--celo)} .accent-g{color:var(--emerald)} .accent-r{color:var(--danger)}
  .mono{font-family:var(--mono)}
  .grid{display:grid;grid-template-columns:1.15fr .85fr;gap:18px;margin-bottom:18px}
  @media (max-width:920px){.grid{grid-template-columns:1fr}}
  .card{
    background:var(--panel);border:1px solid var(--border);border-radius:16px;padding:20px;
  }
  .card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
  .card h2{margin:0;font-size:1rem;letter-spacing:-.01em}
  .tag{font-family:var(--mono);font-size:.72rem;padding:3px 8px;border-radius:6px;background:rgba(255,255,255,.06);color:var(--muted)}
  table{width:100%;border-collapse:collapse;font-size:.84rem}
  th,td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left}
  th{color:var(--muted);font-weight:600;font-size:.74rem;text-transform:uppercase;letter-spacing:.04em}
  .sim-row{display:flex;gap:10px;align-items:center;margin:12px 0}
  input[type=number],input[type=range]{accent-color:var(--celo)}
  .num-input{
    width:130px;padding:10px 12px;border-radius:10px;border:1px solid var(--border);
    background:#090D16;color:var(--text);font-family:var(--mono);font-size:1rem;font-weight:700;
  }
  .sim-box{
    display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px;
  }
  .sim-stat{background:#0B111E;border:1px solid var(--border);border-radius:12px;padding:12px 14px}
  .sim-stat .k{font-size:.73rem;color:var(--muted);text-transform:uppercase}
  .sim-stat .v{font-family:var(--mono);font-size:1.22rem;font-weight:700;margin-top:4px}
  .guard-list{display:grid;gap:10px}
  .guard-item{
    display:flex;justify-content:space-between;align-items:center;gap:10px;
    padding:10px 12px;border-radius:10px;background:#0B111E;border:1px solid var(--border);
    font-size:.82rem;
  }
  .killswitch{
    margin-top:14px;padding:12px 14px;border-radius:12px;
    border:1px solid rgba(244,63,94,.45);background:rgba(244,63,94,.08);
    display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  }
  .btn{
    cursor:pointer;border:none;border-radius:10px;padding:8px 13px;font-family:var(--mono);
    font-size:.78rem;font-weight:700;background:var(--celo);color:#090D16;text-decoration:none;
    display:inline-flex;align-items:center;gap:6px;
  }
  .btn.ghost{background:transparent;color:var(--text);border:1px solid var(--border)}
  .btn.emerald{background:var(--emerald);color:#06130E}
  pre{
    margin:10px 0 0;padding:12px 14px;border-radius:10px;background:#070A12;
    border:1px solid var(--border);overflow-x:auto;font-family:var(--mono);font-size:.77rem;color:#C9D7EC;
  }
  .api-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}
  @media (max-width:920px){.api-grid{grid-template-columns:1fr}}
  .foot{
    margin-top:26px;padding-top:16px;border-top:1px solid var(--border);
    display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;font-size:.8rem;color:var(--muted);
  }
  .foot a{color:var(--celo);text-decoration:none}
</style>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <div class="brand">
      <img src="/icon.svg" alt="Upswing BRL-Rail"/>
      <div>
        <h1>Upswing BRL-Rail Agent</h1>
        <div class="sub">Celo Mainnet (42220) · USDt ↔ Ripio wBRL Stablecoin Corridor · Altana Zero-Ruin Spend Guard</div>
      </div>
    </div>
    <div class="badges">
      <span class="pill live" id="liveBadge"><span class="dot"></span>${isLive ? "TEXTILE RFQ LIVE" : "CACHED FALLBACK"}</span>
      <span class="pill celo">ERC-8021: ${cfg.attributionTag}</span>
      <a class="pill" href="/agent.json" target="_blank">ERC-8004 agent.json</a>
      <a class="pill" href="${cfg.repoUrl}" target="_blank">GitHub ↗</a>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi">
      <div class="label">Live USDt → wBRL Rate</div>
      <div class="val accent-y" id="kpiFwd">R$ ${rateStr}</div>
      <div class="meta">Textile FX RFQ (2 bps fee folded in)</div>
    </div>
    <div class="kpi">
      <div class="label">Reverse wBRL → USDt Implied</div>
      <div class="val accent-g" id="kpiRev">R$ ${revRateStr}</div>
      <div class="meta">Round-trip spread: <span class="mono" id="kpiSpread">${spreadStr}</span> bps</div>
    </div>
    <div class="kpi">
      <div class="label">Instant Corridor Depth</div>
      <div class="val" id="kpiDepth">$${depthStr}</div>
      <div class="meta">Min RFQ: $1.00 USDt ($1.05 round-trip)</div>
    </div>
    <div class="kpi">
      <div class="label">x402 Machine-Payable Rail</div>
      <div class="val accent-g">$0.005</div>
      <div class="meta">USDt (EIP-3009) or 0.03 wBRL (Permit2)</div>
    </div>
  </section>

  <section class="card" style="margin-bottom:22px;border-color:rgba(252,255,82,.25)">
    <div class="card-head">
      <h2>Live Mainnet Proof Ledger · All 4 Loops House Tracks Executed on Celo (42220)</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <span class="pill live"><span class="dot"></span>9 TRACK TXs · 10 VERIFIED MAINNET TXs</span>
        <a class="pill" href="/api/proofs" target="_blank">/api/proofs JSON ↗</a>
      </div>
    </div>
    <div style="font-size:.76rem;color:var(--muted);margin:-6px 0 12px">
      9 live track execution TXs across all 4 sponsor tracks + 1 ERC-8004 Agent <span class="mono">#10154</span> registration TX = <strong>10 Verified Celo Mainnet TXs</strong>.
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
      <div class="sim-stat" style="border-color:rgba(252,255,82,.25)">
        <div class="k">Track 1 · Textile FX Corridor</div>
        <div style="font-weight:700;margin:4px 0" class="accent-y">1.10 USDt ↔ 6.194 wBRL · $0.0018 Spread</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px">Round-trip + CELO gas + independent CeloPG Safe payout · 4/4 TXs ERC-8021 <span class="mono">celo_3eb0fab28eb0</span> verified.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.usdtToWbrlTx}" target="_blank">USDt→wBRL ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.wbrlToUsdtTx}" target="_blank">wBRL→USDt ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.usdtToCeloTx}" target="_blank">USDt→CELO ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track1TextileCorridor.independentPublicGoodsPayout.txHash}" target="_blank">CeloPG Donation ↗</a>
        </div>
      </div>
      <div class="sim-stat" style="border-color:rgba(16,185,129,.25)">
        <div class="k">Altana EIP-7702 Smart Wallet</div>
        <div style="font-weight:700;margin:4px 0" class="accent-g">Grant → Exec → 1-Tx Kill-Switch Blocked</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px">Wallet <span class="mono">0xcF1E...64a7</span> · Post-revoke attempt rejected (<span class="mono">Key hash unknown</span>) · SDK review filed.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.explorerUrl}" target="_blank">Altana Explorer ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.grantSessionTx}" target="_blank">Grant ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.inCapExecutionTx}" target="_blank">Exec ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.killSwitchRevokeTx}" target="_blank">Revoke ↗</a>
          <a class="pill" href="${LIVE_MAINNET_PROOFS.track2AltanaSmartWallet.productReviewIssue}" target="_blank">Review #177 ↗</a>
          <a class="pill" href="/altana" target="_blank">/altana ↗</a>
        </div>
      </div>
      <div class="sim-stat" style="border-color:rgba(16,185,129,.35)">
        <div class="k">Track 3 · Self Agent ID #231 (ZK-Passport)</div>
        <div style="font-weight:700;margin:4px 0" class="accent-g">403 Unverified → 60% Off ($0.002) Settled</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px">Passport strength 100 · Shared human nullifier quota · Settled via <span class="mono">api.x402.celo.org</span>.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="${LIVE_MAINNET_PROOFS.track3SelfAgentId.judgeVerifyUrl}" target="_blank">Self API #231 ↗</a>
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track3SelfAgentId.x402SettlementTx}" target="_blank">x402 TX ↗</a>
          <a class="pill" href="/self-agent" target="_blank">/self-agent ↗</a>
        </div>
      </div>
      <div class="sim-stat" style="border-color:rgba(252,255,82,.35)">
        <div class="k">Agent Vault (Zero-Credential Proxy)</div>
        <div style="font-weight:700;margin:4px 0" class="accent-y">Proxied Login Fill + $0.005 Paid + 403 Cap Block</div>
        <div style="font-size:.76rem;color:var(--muted);margin-bottom:8px"><span class="mono">github.com/login</span> mock-token fill + redacted enclave (<span class="mono">sensitive_data_blocked</span>) + live <span class="mono">limit_reached (per_txn)</span> on $0.019.</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <a class="pill" href="https://celoscan.io/tx/${LIVE_MAINNET_PROOFS.track4AgentVault.x402SettlementTx}" target="_blank">x402 TX ↗</a>
          <a class="pill" href="/agent-vault" target="_blank">/agent-vault ↗</a>
        </div>
      </div>
    </div>
  </section>

  <section class="grid">
    <div class="card">
      <div class="card-head">
        <h2>Brazilian Freelancer / Creator Remittance Simulator</h2>
        <span class="tag">USDt → Ripio wBRL → PIX</span>
      </div>
      <div class="sub" style="color:var(--muted);font-size:.84rem">
        Compute exact onchain Ripio <span class="mono">wBRL</span> output from live Textile FX orderbook tiers versus a 4.5% traditional international bank/PIX wire.
      </div>
      <div class="sim-row">
        <label for="usdAmt" class="mono" style="font-size:.84rem;color:var(--muted)">Payout (USDt):</label>
        <input id="usdAmt" class="num-input" type="number" min="1" max="7000" step="1" value="100"/>
        <input id="usdRange" type="range" min="1" max="1000" step="1" value="100" style="flex:1"/>
      </div>
      <div class="sim-box">
        <div class="sim-stat">
          <div class="k">Upswing Celo Rail Output</div>
          <div class="v accent-g" id="simNetWbrl">R$ 573.60 wBRL</div>
          <div style="font-size:.76rem;color:var(--muted)" id="simRateNote">Rate 5.7360 · 2 bps Textile fee · ~2s finality</div>
        </div>
        <div class="sim-stat">
          <div class="k">Traditional 4.5% Bank / PIX Wire</div>
          <div class="v" id="simLegacy">R$ 547.99 BRL</div>
          <div style="font-size:.76rem;color:var(--muted)">4.5% FX + SWIFT + IOF · 1–3 business days</div>
        </div>
        <div class="sim-stat">
          <div class="k">Net Freelancer Savings</div>
          <div class="v accent-y" id="simSavings">+R$ 25.61 (+$4.46)</div>
          <div style="font-size:.76rem;color:var(--muted)">Saved per payout via Celo Mainnet</div>
        </div>
        <div class="sim-stat">
          <div class="k">Ripio PIX Off-Ramp</div>
          <div style="margin-top:8px"><a id="ripioLink" class="btn emerald" href="https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=573" target="_blank" rel="noopener">Open Ripio PIX Off-Ramp ↗</a></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>Zero-Ruin Spend Guard (Altana Session Policy)</h2>
        <span class="tag">EIP-7702 + KeyStore</span>
      </div>
      <div class="guard-list">
        <div class="guard-item">
          <span><strong>Onchain Daily Spend Cap</strong><br/><span style="color:var(--muted)">Enforced by Altana EIP-7702 Account &amp; x402 SDK</span></span>
          <span class="mono accent-y">5.00 USDt / 30 wBRL / 0.50 CELO</span>
        </div>
        <div class="guard-item">
          <span><strong>Allowlisted Contracts Only</strong><br/><span class="mono" style="color:var(--muted);font-size:.74rem">LimitOrderReactor · VaultOrderExecutor · Permit2 · USDt · wBRL</span></span>
          <span class="mono accent-g">STRICT</span>
        </div>
        <div class="guard-item">
          <span><strong>Session TTL Expiry</strong><br/><span style="color:var(--muted)">Auto-expires with zero tx needed</span></span>
          <span class="mono">7d Rolling Window</span>
        </div>
        <div class="guard-item">
          <span><strong>Altana KeyStore Registry</strong><br/><span class="mono" style="color:var(--muted);font-size:.74rem">${CONTRACTS.ALTANA_KEYSTORE}</span></span>
          <a class="pill" href="https://celoscan.io/address/${CONTRACTS.ALTANA_KEYSTORE}" target="_blank">Celoscan ↗</a>
        </div>
      </div>
      <div class="killswitch">
        <div>
          <strong class="accent-r">1-Tx Emergency Kill-Switch: <span class="mono">revokeSession()</span></strong>
          <div style="font-size:.78rem;color:var(--muted)">Admin revokes compromised agent session atomically on Account + KeyStore. Subsequent agent spends REVERT onchain.</div>
        </div>
        <span class="tag" style="color:#FDA4AF;border:1px solid rgba(244,63,94,.4)">MONOTONIC</span>
      </div>
    </div>
  </section>

  <section class="grid">
    <div class="card">
      <div class="card-head">
        <h2>Live Textile FX Orderbook (USDt → wBRL)</h2>
        <button class="btn ghost" id="refreshBtn" type="button">↻ Refresh Live</button>
      </div>
      <table>
        <thead><tr><th>Sell Size</th><th>Receive (Net of 2 bps)</th><th>Rate (wBRL/USDt)</th></tr></thead>
        <tbody id="fwdBody">${fwdRows}</tbody>
      </table>
    </div>
    <div class="card">
      <div class="card-head">
        <h2>Reverse Liquidity (wBRL → USDt)</h2>
        <span class="tag">Min: ${(rev?.minSellHuman || 5.73).toFixed(2)} wBRL</span>
      </div>
      <table>
        <thead><tr><th>Sell Size</th><th>Receive USDt</th><th>Implied BRL/USD</th></tr></thead>
        <tbody id="revBody">${revRows}</tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <h2>x402 Machine-Payable API Catalog (USDt EIP-3009 &amp; Ripio wBRL Permit2)</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" id="probeFxBtn" type="button">Probe 402: /v1/x402/fx-quote</button>
        <button class="btn ghost" id="probeGuardBtn" type="button">Probe 402: /v1/x402/guard-check</button>
      </div>
    </div>
    <div class="api-grid">
      <div>
        <div style="font-size:.84rem;color:var(--muted)">
          Accepts gasless <strong>USDt</strong> (<span class="mono">eip3009</span>), <strong>Ripio wBRL</strong> (<span class="mono">permit2</span> + <span class="mono">Real Brasileño</span> + <span class="mono">eip2612GasSponsoring</span>), <strong>USDC</strong>, and <strong>USAt</strong> settled via <span class="mono">api.x402.celo.org</span> directly to PayTo <span class="mono">${cfg.payTo}</span>.
        </div>
        <pre># Inspect live HTTP 402 x402 v2 payment challenge
curl -i "${cfg.publicUrl}/v1/x402/fx-quote?amountUsd=100"

# Pay &amp; execute via Celo @celo/buy CLI ($0.005 USDt)
npx --yes @celo/buy@0.8.8 curl --token USDT --max-amount 0.01 \\
  "${cfg.publicUrl}/v1/x402/fx-quote?amountUsd=100"

# Pre-trade Zero-Ruin safety verification for autonomous agents
curl -i "${cfg.publicUrl}/v1/x402/guard-check?target=${CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR}&amp;amountUsd=25"</pre>
      </div>
      <div>
        <div style="font-size:.82rem;color:var(--muted);display:flex;justify-content:space-between">
          <span>Live x402 Probe Output</span>
          <span class="mono" id="probeStatus">Ready — click a Probe button</span>
        </div>
        <pre id="probeOutput" style="max-height:215px;overflow:auto">{
  "payTo": "${cfg.payTo}",
  "attributionTag": "${cfg.attributionTag}",
  "erc8004Registry": "${cfg.erc8004Registry}",
  "x402Facilitator": "${cfg.facilitatorUrl}",
  "wBRLDomainName": "Real Brasileño",
  "extensions": ["eip2612GasSponsoring", "builder-code"]
}</pre>
      </div>
    </div>
  </section>

  <section class="grid" style="margin-top:18px">
    <div class="card">
      <div class="card-head">
        <h2>Track 3 · Self Agent ID (ZK Passport Proof-of-Human)</h2>
        <span class="tag">${cfg.selfAgentId > 0 ? `AGENT #${cfg.selfAgentId}` : "PENDING PASSPORT SCAN"}</span>
      </div>
      <div style="font-size:.83rem;color:var(--muted);margin-bottom:12px">
        Cryptographic <span class="mono">x-self-agent-*</span> signature recovery + live Celo Mainnet <span class="mono">SelfAgentRegistry</span> reads gate institutional corridor discounts &amp; shared per-human nullifier quotas.
      </div>
      <div class="guard-list">
        <div class="guard-item">
          <span><strong>SelfAgentRegistry (Celo 42220)</strong><br/><span class="mono" style="color:var(--muted);font-size:.73rem">${cfg.selfAgentRegistry}</span></span>
          <a class="pill" href="https://celoscan.io/address/${cfg.selfAgentRegistry}" target="_blank">Celoscan ↗</a>
        </div>
        <div class="guard-item">
          <span><strong>Verified-Human x402 Tier</strong><br/><span style="color:var(--muted)">60% fee discount + shared nullifier quota (${cfg.selfDailyQuotaPerHuman}/human/day)</span></span>
          <span class="mono accent-g">$0.002 USDt</span>
        </div>
        <div class="guard-item">
          <span><strong>Unverified Agent Gate</strong><br/><span style="color:var(--muted)">Unsigned or unverified agents rejected on <span class="mono">/v1/x402/verified-fx-quote</span></span></span>
          <span class="mono accent-r">HTTP 403</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn ghost" id="probeSelfStatusBtn" type="button">Inspect /self-agent</button>
        <button class="btn ghost" id="probeSelfGateBtn" type="button">Test 403 Gate (/verified-fx-quote)</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h2>Agent Vault (Zero-Credential Proxy + x402 Wallet)</h2>
        <span class="tag">MOCK TOKENS ONLY</span>
      </div>
      <div style="font-size:.83rem;color:var(--muted);margin-bottom:12px">
        Agents fill regular website login forms (e.g. <span class="mono">${cfg.agentVaultTargetSite}</span>) strictly with <span class="mono">av_login_*</span> mock tokens inside Agent Vault&rsquo;s URL-locked enclave (post-fill screenshots redacted &amp; DOM blocked) and pay x402 on Celo via <span class="mono">av_wallet_*</span> &mdash; zero passwords or card numbers ever touch LLM context.
      </div>
      <div class="guard-list">
        <div class="guard-item">
          <span><strong>Hosted MCP &amp; API</strong><br/><span class="mono" style="color:var(--muted);font-size:.73rem">${cfg.agentVaultMcpUrl}</span></span>
          <span class="mono accent-y">OAuth / Bearer</span>
        </div>
        <div class="guard-item">
          <span><strong>Zero-Credential Validator</strong><br/><span style="color:var(--muted)">Blocks raw PANs, passwords &amp; private keys before fill</span></span>
          <span class="mono accent-g">ACTIVE</span>
        </div>
        <div class="guard-item">
          <span><strong>Signed Webhook Receiver</strong><br/><span class="mono" style="color:var(--muted);font-size:.73rem">POST /api/agent-vault/webhook (X-AgentPay-Signature)</span></span>
          <span class="mono">${cfg.agentVaultWebhookSecret ? "BOUND" : "READY"}</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn ghost" id="probeVaultBtn" type="button">Inspect /agent-vault</button>
      </div>
    </div>
  </section>

  <footer class="foot">
    <div>Built by <strong>Upswing Labs</strong> · PayTo <a href="https://celoscan.io/address/${cfg.payTo}" target="_blank" class="mono">${cfg.payTo}</a> · ERC-8004 <a href="https://8004scan.io/agents/celo/${cfg.erc8004AgentId}" target="_blank" class="mono">#${cfg.erc8004AgentId}</a></div>
    <div>
      <a href="/health">/health</a> ·
      <a href="/agent.json">/agent.json</a> ·
      <a href="/api/proofs">/api/proofs</a> ·
      <a href="/altana">/altana</a> ·
      <a href="/self-agent">/self-agent</a> ·
      <a href="/agent-vault">/agent-vault</a> ·
      <a href="/api/corridor/live">/api/corridor/live</a> ·
      <a href="/api/corridor/preview?pair=usdt-wbrl&amp;amount=1.10">/api/corridor/preview</a> ·
      <a href="${cfg.repoUrl}" target="_blank">Upswing-Labs/celo-brl-rail-agent</a>
    </div>
  </footer>
</div>

<script>
const CFG = ${configJson};
let CORRIDOR = ${initialCorridorJson};

function interpRate(levels, amt, fallback) {
  if (!levels || !levels.length) return fallback;
  const s = [...levels].sort((a, b) => a.sellHuman - b.sellHuman);
  if (amt <= s[0].sellHuman) return s[0].rate || fallback;
  if (amt >= s[s.length - 1].sellHuman) return s[s.length - 1].rate || fallback;
  for (let i = 0; i < s.length - 1; i++) {
    if (amt >= s[i].sellHuman && amt <= s[i + 1].sellHuman) {
      const w = (amt - s[i].sellHuman) / Math.max(1e-9, s[i + 1].sellHuman - s[i].sellHuman);
      return s[i].rate + (s[i + 1].rate - s[i].rate) * w;
    }
  }
  return fallback;
}

function updateSim(val) {
  const amt = Math.max(1, Number(val) || 100);
  const fwd = CORRIDOR.usdtToWbrl || {};
  const rate = interpRate(fwd.levels, amt, fwd.effectiveRate || 5.7359);
  const mid = CORRIDOR.midRateBrlPerUsd || rate;
  const netWbrl = amt * rate;
  const legacyBrl = amt * mid * 0.955;
  const saveBrl = netWbrl - legacyBrl;
  const saveUsd = mid > 0 ? saveBrl / mid : 0;
  document.getElementById("simNetWbrl").textContent = "R$ " + netWbrl.toFixed(2) + " wBRL";
  document.getElementById("simRateNote").textContent = "Rate " + rate.toFixed(4) + " · 2 bps Textile fee · ~2s finality";
  document.getElementById("simLegacy").textContent = "R$ " + legacyBrl.toFixed(2) + " BRL";
  document.getElementById("simSavings").textContent = "+R$ " + saveBrl.toFixed(2) + " (+$" + saveUsd.toFixed(2) + ")";
  document.getElementById("ripioLink").href = "https://ramp.ripio.com/?country=BR&chain=42220&token=WBRL&amount=" + Math.max(1, Math.floor(netWbrl));
}

const numEl = document.getElementById("usdAmt");
const rngEl = document.getElementById("usdRange");
numEl.addEventListener("input", () => { rngEl.value = Math.min(1000, Number(numEl.value) || 1); updateSim(numEl.value); });
rngEl.addEventListener("input", () => { numEl.value = rngEl.value; updateSim(rngEl.value); });
updateSim(100);

document.getElementById("refreshBtn").addEventListener("click", async () => {
  const btn = document.getElementById("refreshBtn");
  btn.textContent = "Refreshing...";
  try {
    const r = await fetch("/api/corridor/live");
    CORRIDOR = await r.json();
    document.getElementById("kpiFwd").textContent = "R$ " + Number(CORRIDOR.usdtToWbrl.effectiveRate).toFixed(4);
    document.getElementById("kpiRev").textContent = "R$ " + Number(CORRIDOR.wbrlToUsdt.impliedBrlPerUsd).toFixed(4);
    document.getElementById("kpiSpread").textContent = Number(CORRIDOR.roundTripSpreadBps).toFixed(2);
    document.getElementById("kpiDepth").textContent = "$" + Math.round(CORRIDOR.usdtToWbrl.maxSellHuman).toLocaleString("en-US");
    updateSim(numEl.value);
  } finally {
    btn.textContent = "↻ Refresh Live";
  }
});

async function probe(path) {
  const st = document.getElementById("probeStatus");
  const out = document.getElementById("probeOutput");
  st.textContent = "Fetching " + path + "...";
  try {
    const r = await fetch(path);
    const body = await r.json();
    st.textContent = "HTTP " + r.status + " · PAYMENT-REQUIRED=" + (r.headers.get("PAYMENT-REQUIRED") ? "present" : "none");
    out.textContent = JSON.stringify(body, null, 2);
  } catch (e) {
    st.textContent = "Error";
    out.textContent = String(e);
  }
}
document.getElementById("probeFxBtn").addEventListener("click", () => probe("/v1/x402/fx-quote?amountUsd=" + encodeURIComponent(numEl.value)));
document.getElementById("probeGuardBtn").addEventListener("click", () => probe("/v1/x402/guard-check?target=${CONTRACTS.TEXTILE_LIMIT_ORDER_REACTOR}&amountUsd=" + encodeURIComponent(numEl.value)));
document.getElementById("probeSelfStatusBtn").addEventListener("click", () => probe("/self-agent"));
document.getElementById("probeSelfGateBtn").addEventListener("click", () => probe("/v1/x402/verified-fx-quote?amountUsd=" + encodeURIComponent(numEl.value)));
document.getElementById("probeVaultBtn").addEventListener("click", () => probe("/agent-vault"));
</script>
</body>
</html>`;
}

