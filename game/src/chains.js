// Discovery chains: one find unlocks the next move.
//
// Three chains run the Reach's secrets. Each names a trigger body, the act
// that springs it (a scan or a survey), and the hidden body it reveals:
//   the beacon's song -> The Hollow (scanning the beacon)
//   Kess's relic shards -> the Vault of Kess (surveying Kess)
//   Pell's xenobloom pulse -> the Tidepool (surveying Pell)
// A chain fires once: the revealed body stops being hidden, joins the chart,
// and the autopilot (and the pilot) gets a new place worth flying to.

import { hiddenBodies } from './system.js';

/** Every chain, in the order the fiction tells them. */
export const DISCOVERY_CHAINS = [
  { trigger: 'beacon', act: 'scanned', reveals: 'hollow', line: 'The beacon’s coordinates resolve' },
  { trigger: 'kess', act: 'surveyed', reveals: 'vault', line: 'The shard pattern on Kess resolves' },
  { trigger: 'pell', act: 'surveyed', reveals: 'tidepool', line: 'Pell’s bloom answers a pulse from far out' },
];

/** The hidden body a chain reveals, still hidden, or null. */
function hiddenTarget(system, chain) {
  return hiddenBodies(system).find((body) => body.id === chain.reveals) ?? null;
}

/**
 * Fire every chain whose trigger body was just acted on. `act` is 'scanned'
 * or 'surveyed'. Returns the bodies revealed, in chain order.
 */
export function fireDiscoveryChains(system, triggerBody, act) {
  const revealed = [];
  for (const chain of DISCOVERY_CHAINS) {
    if (chain.trigger !== triggerBody.id || chain.act !== act) continue;
    const target = hiddenTarget(system, chain);
    if (!target) continue;
    target.hidden = false;
    revealed.push({ body: target, line: chain.line });
  }
  return revealed;
}

/** How many chains are still unrevealed — the secrets the Reach still owes. */
export function chainsLeft(system) {
  return DISCOVERY_CHAINS.filter((chain) => {
    const target = system.chartables.find((body) => body.id === chain.reveals);
    return target && target.hidden;
  }).length;
}
