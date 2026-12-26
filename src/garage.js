// THE GARAGE.
//
// Until now money was a score. You earned it from sprints and orders, it went up, and nothing in
// the game ever asked for it back - which means every job paid in a number rather than in
// anything you could feel. A game where the reward is a counter is a game that stops mattering
// the moment you notice the counter does not do anything.
//
// THREE UPGRADES, THREE LEVELS, AND THEY CHANGE THE DRIVING. Not cosmetics, not a percentage on a
// sheet: engine changes what the throttle does, tyres change what the wheel does, plating changes
// what a wall costs. Every one of them is a number the car already used, so there is nothing to
// keep in sync - the garage edits DRIVE and DAMAGE from their original values and the physics
// never knows it happened.
//
// WHY A MENU AND NOT A PLACE ON THE MAP. A garage you have to drive to sounds more like the games
// this is a tribute to, and it is worse for this one: it puts a dead drive between earning money
// and spending it, and on a phone, held in two hands in landscape, it means a trip across town
// before you can act on a decision you have already made. The menu pauses the game; the decision
// is the content, not the journey to it.

import { DRIVE, DAMAGE, BASE_DRIVE, bodyOf } from './car.js'

// The untouched car. Captured ONCE, at module load, before anything has been bought - every
// apply() recomputes from these rather than scaling what is already there, or buying level 1
// three times would compound into a rocket.
const BASE = {
  power: BASE_DRIVE.power, topSpeed: BASE_DRIVE.topSpeed, grip: BASE_DRIVE.grip,
  turn: BASE_DRIVE.turn, scale: DAMAGE.scale,
}

export const UPGRADES = [
  {
    key: 'engine', name: 'ENGINE', blurb: 'pulls harder, runs faster',
    cost: [900, 2200, 5000],
    power: [1, 1.12, 1.26, 1.42],
    topSpeed: [1, 1.06, 1.13, 1.21],
  },
  {
    key: 'tyres', name: 'TYRES', blurb: 'holds the line, turns tighter',
    cost: [800, 1900, 4200],
    grip: [1, 1.1, 1.22, 1.36],
    turn: [1, 1.05, 1.1, 1.16],
  },
  {
    key: 'plating', name: 'PLATING', blurb: 'a wall costs less',
    cost: [1100, 2600, 5600],
    armour: [1, .78, .6, .44],
  },
]

// THE LOCK-UP. Bought once, and it is the only thing in the game that money buys which is not a
// number going up. Without it every session starts you in the same stock hatchback and the car
// you spent twenty minutes looking for is gone the moment you close the tab - which quietly makes
// four car bodies a thing you look at rather than a thing you collect. With it, the car you were
// driving when you stopped is the car you come back to.
//
// It is also the answer to a hole the garage left: three upgrades at three levels is about
// $27,000 of spending, and after that money went back to being a score with nothing to buy.
export const LOCKUP = { cost: 9000 }

export const MAX_LEVEL = 3

export function priceOf(u, level) {
  return level >= MAX_LEVEL ? null : u.cost[level]
}

// WHAT YOU BOUGHT TIMES WHAT YOU ARE DRIVING. The upgrades belong to the player and the shape
// belongs to the car, so a van with a full engine is still a van and a stolen sports car is fast
// before you have spent a penny. Both are multipliers on the ONE original tuning, recomputed from
// it every time - never applied on top of whatever is there now.
export function applyUpgrades(levels, bodyKey = 'hatch') {
  const L = k => Math.max(0, Math.min(MAX_LEVEL, (levels && levels[k]) || 0))
  const eng = UPGRADES[0], tyr = UPGRADES[1], pla = UPGRADES[2]
  const b = bodyOf(bodyKey).drive
  DRIVE.power    = BASE.power    * eng.power[L('engine')]       * b.power
  DRIVE.topSpeed = BASE.topSpeed * eng.topSpeed[L('engine')]    * b.topSpeed
  DRIVE.grip     = BASE.grip     * tyr.grip[L('tyres')]         * b.grip
  DRIVE.turn     = BASE.turn     * tyr.turn[L('tyres')]
  DAMAGE.scale   = BASE.scale    * pla.armour[L('plating')]
}

// What the car is, in the three numbers a player would actually compare.
export function spec() {
  return {
    topSpeed: Math.round(DRIVE.topSpeed * 2.237),   // mph, the unit the HUD already speaks
    power: Math.round(DRIVE.power * 10) / 10,
    armour: Math.round((1 - DAMAGE.scale / BASE.scale) * 100),
  }
}
