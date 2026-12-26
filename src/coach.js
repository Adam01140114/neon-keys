// THE FIRST MINUTE.
//
// Somebody handed this link opens a town, a car and a HUD that says WANTED  RED CAR, and nothing
// tells them that any of it is addressed to them. Everything this game can do is behind a key
// they have not been told about, and the title screen's one line of key bindings is read by
// nobody - it is the thing you skip to get to the game.
//
// So the game says one thing at a time, in the order you would need it, and each line waits until
// you have actually done the thing before moving on. A tutorial that advances on a TIMER teaches
// the fast reader and talks over everybody else.
//
// IT HAPPENS ONCE. The flag is in the save beside the money, so a second visit is the game, not
// the lesson. Every line also has a patience: if you have not done the thing after a while it
// moves on anyway, because a hint you cannot dismiss is a hint that becomes furniture.
export const COACH = [
  {
    key: 'drive',
    text: g => g.touch ? 'A THUMB ON EACH SIDE STEERS' : 'W A S D  TO DRIVE',
    done: g => g.speed > 9,
    patience: 22,
  },
  {
    key: 'order',
    // named from the same table the HUD uses, so the lesson can never ask for a colour the shop
    // is not actually asking for
    text: g => g.wantName ? 'THE SHOP WANTS A ' + g.wantName + ' CAR' : 'THE SHOP WANTS A CAR',
    done: g => g.orderTaken,
    patience: 26,
  },
  {
    key: 'steal',
    text: g => g.touch ? 'IN/OUT  TO LEAVE A CAR AND TAKE ONE' : 'E  TO LEAVE A CAR AND TAKE ONE',
    done: g => g.orderTaken,
    patience: 24,
  },
  {
    key: 'deliver',
    text: () => 'THE GREEN PAD IS THE DROP',
    done: g => !g.orderTaken,
    patience: 30,
  },
  {
    key: 'sprint',
    text: g => g.touch ? 'MENU HAS THE MAP AND THE GARAGE' : 'R  SPRINT   TAB  MAP   G  GARAGE',
    done: () => false,
    patience: 12,
  },
]

// THE ONE RULE A PLAYER CANNOT GUESS. Stars do not tick away on their own: they fall only while
// no police car is near, and the cars go looking at the spot you were LAST seen. So the move is to
// put distance between you and that spot - which is the opposite of what a cornered player does,
// and nothing in the game said it. Shown once, the first time you have a star.
export const CHASE_TIP = 'DRIVE AWAY FROM WHERE THEY LAST SAW YOU'
export const needsChaseTip = (wanted, shown) => wanted > 0 && !shown

export function makeCoach(skip) {
  return { at: skip ? COACH.length : 0, since: null, done: !!skip }
}

// Returns the line to print, or null. Call it once a frame with the state it asks about.
export function stepCoach(c, g, t) {
  if (!c || c.done) return null
  const step = COACH[c.at]
  if (!step) { c.done = true; return null }
  if (c.since === null) c.since = t

  // THE STEAL LINE IS SKIPPED IF YOU ARE ALREADY OUT OF THE CAR - being told how to do the thing
  // you are in the middle of doing reads as the game not watching.
  const over = step.done(g) || (t - c.since) > step.patience
  if (over) {
    c.at++
    c.since = t
    if (c.at >= COACH.length) { c.done = true; return null }
    return COACH[c.at].text(g)
  }
  return step.text(g)
}
