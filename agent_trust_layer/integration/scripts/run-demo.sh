#!/usr/bin/env bash
# End-to-end demo: boots Surfpool (mainnet-fork), deploys the program, runs the
# TypeScript E2E script with assertions. Single entrypoint: `npm run demo`.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INTEGRATION_ROOT="$(cd "$HERE/.." && pwd)"
PROJECT_ROOT="$(cd "$INTEGRATION_ROOT/.." && pwd)"
RPC_URL="${ATL_RPC_URL:-http://127.0.0.1:8899}"
PORT="${ATL_PORT:-8899}"
LOG_DIR="$INTEGRATION_ROOT/logs"
mkdir -p "$LOG_DIR"

PROGRAM_ID="3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi"
PROGRAM_SO="$PROJECT_ROOT/target/deploy/agent_trust_layer.so"
PROGRAM_KP="$PROJECT_ROOT/target/deploy/agent_trust_layer-keypair.json"
DEPLOYER_KP="$PROJECT_ROOT/keys/deployer.json"

STARTED_SURFPOOL=0
SURFPOOL_PID=""

cleanup() {
  if [[ "$STARTED_SURFPOOL" == "1" && -n "$SURFPOOL_PID" ]]; then
    echo "→ stopping surfpool (pid $SURFPOOL_PID)"
    kill "$SURFPOOL_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

rpc_up() {
  solana --url "$RPC_URL" cluster-version >/dev/null 2>&1
}

echo "→ integration root: $INTEGRATION_ROOT"

# 1. Ensure a surfnet is running.
if rpc_up; then
  echo "→ surfnet already running at $RPC_URL — reusing it"
else
  echo "→ starting surfpool (mainnet fork, --no-deploy) on port $PORT"
  ( cd "$PROJECT_ROOT" && surfpool start --no-tui --no-deploy --no-studio \
      --port "$PORT" --airdrop-keypair-path "$DEPLOYER_KP" -q 1000000000000 \
      --log-path "$LOG_DIR" >"$LOG_DIR/surfpool.out" 2>&1 & echo $! >"$LOG_DIR/surfpool.pid" )
  SURFPOOL_PID="$(cat "$LOG_DIR/surfpool.pid")"
  STARTED_SURFPOOL=1
  echo "→ surfpool pid $SURFPOOL_PID; waiting for RPC..."
  for i in $(seq 1 40); do
    if rpc_up; then break; fi
    sleep 0.5
  done
  rpc_up || { echo "✗ surfpool RPC did not come up"; exit 1; }
fi

# 2. Deploy (or upgrade) the program.
echo "→ deploying program $PROGRAM_ID"
solana program deploy "$PROGRAM_SO" \
  --program-id "$PROGRAM_KP" \
  --keypair "$DEPLOYER_KP" \
  --upgrade-authority "$DEPLOYER_KP" \
  --url "$RPC_URL" >/dev/null
echo "→ program is executable"

# 3. Run the E2E assertions.
echo "→ running E2E script"
cd "$INTEGRATION_ROOT"
ATL_RPC_URL="$RPC_URL" npx tsx src/demo.ts
