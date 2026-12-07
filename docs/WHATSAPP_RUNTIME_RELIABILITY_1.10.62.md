# WhatsApp Runtime Watchdog & Recovery — Ocha v1.10.62

## Scope
The rental scheduler and NADI sidecar can remain active while the Baileys socket is absent or disconnected. Scheduler completion is not proof that WhatsApp is online.

## Watchdog policy
- A watchdog runs every 15 seconds and compares Ocha connection state with the native Baileys WebSocket.
- A connecting socket is recoverable after 75 seconds; an application state reported as open while the native transport is not open is recoverable after 20 seconds; a closed socket still attached to Ocha has a five-second grace.
- If there is no socket, reconnect timer, startup attempt, recovery or owner-intervention gate for 10 seconds, one reconnect is scheduled.
- Before calling sock.end(), the watchdog waits for the actual connection.update close event. If Baileys does not emit close within five seconds, Ocha records INTERVENTION_REQUIRED and does not create a second socket.
- Unknown transport facts remain UNVERIFIABLE and do not terminate a socket. No inbound traffic alone is not a failure.
- Existing 401/403/411/440/500 owner-intervention safeguards remain intact. Credentials are never deleted or renamed by the watchdog.

## Runtime status
A redacted status snapshot is atomically written to data/runtime/whatsapp-runtime.json every 10 seconds with file mode 0600. It records process identity, connection state, socket generation, reconnect state, sanitized disconnect code/time, last inbound timestamp and event-loop delay. It contains no message body, JID, auth key or provider credential.

Run: npm run runtime:status

The status reader verifies process identity and heartbeat freshness before accepting SOCKET_OPEN. An old JSON file is not proof of a live process.

## Safe update
Run `npm run update` from a clean Git checkout on `main`. The updater verifies official remote identity, clean working tree and fast-forward ancestry. It never resets, force-pulls, rebases or modifies auth/session data. For PM2, it stops and restarts the one process registered for this root. For foreground terminal use, stop the existing bot with Ctrl+C, then run `npm run update`; after validation the updater starts `npm start` in the same terminal. If a live runtime lock remains, it refuses. Source ZIP workspaces without `.git` metadata must first be reconciled with a Git checkout.

## Operational acceptance
1. Confirm runtime:status reports SOCKET_OPEN after login.
2. Verify a quiet chat remains healthy while the native WebSocket is open.
3. Test stuck connecting, state mismatch, missing socket and close-event timeout.
4. Test terminal disconnect and verify owner intervention is not bypassed.
5. In staging, verify host restart starts exactly one Ocha process.

Do not test recovery by deleting production auth state. Live WhatsApp and host supervisor behavior require VPS validation.

## Artificial Consciousness Maintenance Report
- Subsystem reviewed: NADI lifecycle and Ocha-to-NADI process boundary.
- Finding: NADI heartbeat and WhatsApp socket liveness are separate signals; one cannot prove the other.
- NADI kernel, formulas, affective appraisal, neuromodulation, memory and HTTP API were not changed because they are not causal to the transport defect.
- Next research opportunity: measure recovery latency and heartbeat drift from real telemetry. Computational metrics are not evidence of subjective consciousness.
