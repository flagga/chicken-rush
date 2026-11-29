import { clonePlayer, createPlayer, stepPlayer, type InputFrame, type PlayerState, type SimContext } from '../player.ts';

/**
 * Beam search over held-button macro actions using the deterministic simulation.
 * Used to prove that a build can finish a level (no softlock) and to compare builds by finish time.
 * It is a feasibility tool, not an optimal player: finish times are upper bounds.
 */

export interface RouteSearchOptions {
  beamWidth?: number;
  /** Ticks each macro action is held. */
  actionTicks?: number;
  maxTicks?: number;
  allowSprint?: boolean;
  /** Plan from a given state/tick instead of the spawn (bots re-planning after a collision). */
  from?: { state: PlayerState; tick: number };
}

export interface RouteSearchResult {
  finished: boolean;
  /** Tick index after which the finish line was crossed, or ticks searched if not finished. */
  ticks: number;
  inputs: InputFrame[];
  bestProgress: number;
  bestCheckpoint: number;
}

interface Node {
  state: PlayerState;
  parent: Node | null;
  action: InputFrame | null;
}

const f = (left: boolean, right: boolean, jump: boolean, sprint: boolean): InputFrame => ({ left, right, jump, sprint });

function buildActions(allowSprint: boolean): InputFrame[] {
  const actions = [
    f(false, false, false, false),
    f(false, false, true, false),
    f(false, true, false, false),
    f(false, true, true, false),
    f(true, false, false, false),
    f(true, false, true, false),
  ];
  if (allowSprint) actions.push(f(false, true, false, true), f(false, true, true, true), f(true, false, true, true));
  return actions;
}

export function searchRoute(ctx: SimContext, options: RouteSearchOptions = {}): RouteSearchResult {
  const beamWidth = options.beamWidth ?? 64;
  const actionTicks = options.actionTicks ?? 6;
  const maxTicks = options.maxTicks ?? ctx.config.race.timeLimitSeconds * ctx.config.physics.tickRate;
  const actions = buildActions(options.allowSprint ?? true);

  const startTick = options.from?.tick ?? 0;
  let beam: Node[] = [{ state: options.from ? clonePlayer(options.from.state) : createPlayer(ctx), parent: null, action: null }];
  let best = beam[0]!;
  for (let tick = startTick; tick < startTick + maxTicks; tick += actionTicks) {
    const candidates = new Map<string, { node: Node; score: number }>();
    let finished: Node | null = null;
    for (const node of beam) {
      for (const action of actions) {
        const s = clonePlayer(node.state);
        for (let i = 0; i < actionTicks && s.status === 'alive'; i++) stepPlayer(s, action, ctx, tick + i);
        if (s.status === 'dead') continue;
        const child: Node = { state: s, parent: node, action };
        if (s.status === 'finished') {
          if (!finished || s.finishTick! < finished.state.finishTick!) finished = child;
          continue;
        }
        const score = s.checkpoint * 1e6 + s.progress;
        const key = [s.checkpoint, Math.round(s.x / 8), Math.round(s.y / 8), Math.round(s.vx / 40), Math.round(s.vy / 80), s.grounded, s.airJumpsUsed, s.exhausted].join('|');
        const prev = candidates.get(key);
        if (!prev || prev.score < score) candidates.set(key, { node: child, score });
      }
    }
    if (finished) return result(finished, true, finished.state.finishTick!, actionTicks);
    if (candidates.size === 0) break;
    // Half the beam is reserved for grounded states: otherwise jumps into an abyss (briefly more progress)
    // crowd out the chicken that waits at the edge for a moving platform.
    const sorted = [...candidates.values()].sort((a, b) => b.score - a.score).map((c) => c.node);
    const grounded = sorted.filter((n) => n.state.grounded).slice(0, Math.ceil(beamWidth / 2));
    beam = [...new Set([...grounded, ...sorted.slice(0, beamWidth)])];
    if (score(beam[0]!) > score(best)) best = beam[0]!;
  }
  return result(best, false, startTick + maxTicks, actionTicks);
}

function score(n: Node): number {
  return n.state.checkpoint * 1e6 + n.state.progress;
}

function result(node: Node, finished: boolean, ticks: number, actionTicks: number): RouteSearchResult {
  const macro: InputFrame[] = [];
  for (let n: Node | null = node; n?.action; n = n.parent) macro.push(n.action);
  macro.reverse();
  const inputs = macro.flatMap((a) => Array.from({ length: actionTicks }, () => a));
  return { finished, ticks, inputs, bestProgress: node.state.progress, bestCheckpoint: node.state.checkpoint };
}

/** Replays a recorded input sequence from the spawn; used to check determinism of search results. */
export function replay(ctx: SimContext, inputs: InputFrame[]): PlayerState {
  const p = createPlayer(ctx);
  inputs.forEach((input, tick) => stepPlayer(p, input, ctx, tick));
  return p;
}
