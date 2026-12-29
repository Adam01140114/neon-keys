# Full transcript, pulled from YouTube's transcript panel 2026-12-28

Source: youtube.com/watch?v=J1UWxP6eYUk - "I Remade GTA 6 as a Retro Game" by
Grenzo. This is the SPECIFICATION. Earlier work here used a summary of this
file; where the two disagree, this one wins.

## Chapter 2: Establishing the retro look
2:15  You'd think the easy way to make a 3D game look retro is just to slap a
      pixel filter on it. And you can, but it just looks bad. Everything smears
      and the whole screen kind of shimmers every time the camera moves.
2:22  So instead, the game actually draws itself at a smaller resolution and
      blows it up so that every pixel is a crisp square. AND THE CAMERA ONLY
      MOVES ONE PIXEL AT A TIME, SO NOTHING SHIMMERS.
2:39  Real pixel art doesn't have smooth shading. Instead, an artist would
      usually pick around three colors for an object: lit, kind of lit, and
      shadow, so I made the lighting do the same thing. AND THE SHADOWS ARE
      PURPLE RATHER THAN GRAY because outside shadows are lit by the blue sky.
2:58  Lastly, I gave every object its own black outline because that's a big
      part of the pixel art style.

## Chapter 6: Vehicles and traffic systems
8:02  If you hit zero, it catches fire and eventually blows up. Also, THERE ARE
      PARTS ON EACH VEHICLE THAT CAN FALL OFF when enough damage is dealt.
8:15  The explosion can also cause other cars to catch fire, so you can set off
      a whole chain reaction.
8:31  I made a script to randomly park a couple hundred of them in driveways and
      parking lots all over town.
8:47  THE NICER A CAR IS, THE LESS CHANCE IT HAS OF SPAWNING. The script also
      RANDOMIZES THE COLOR of each car out of A SET PALETTE FOR THAT MODEL.

## Chapter 7: NPC creation and behavior - THE CHARACTER SYSTEM
9:06  The way I handled traffic was giving each road invisible lines running
      down each lane, and the intersections had curved lines for every possible
      turn the drivers could make.
10:08 Obviously I want lots of NPC variety. But IT'S NOT REALISTIC TO MAKE
      HUNDREDS OF SEPARATE SPRITE SHEETS with their own animations. We need to
      find a different, smarter way to handle this.
10:15 So I completely changed how the character art works. I TOOK JASON'S SPRITE
      AND TURNED IT INTO A BLANK BODY.
10:25 INSTEAD OF ITS REAL COLORS, EVERY PART IS DRAWN IN ITS OWN PLACEHOLDER
      COLOR. One for his shirt, one for his arms, one for his shorts, his
      shoes, and so on. EACH WITH A FEW SHADES FOR THE LIGHTING.
10:35 THEN THE GAME GOES THROUGH THE BODY PIXEL BY PIXEL AND PAINTS EACH PART
      WITH WHATEVER HE'S WEARING. So a tank top is just his arms painted skin
      color, and his shorts the same thing.
10:43 HAIR, HATS, AND SUNGLASSES ARE SEPARATE PIECES THAT GET ATTACHED TO THE
      HEAD. I added three of these blank bodies: a regular guy, a woman, and a
      bigger person. And EVERY ANIMATION ONLY HAS TO BE DRAWN ONCE FOR EACH OF
      THEM.
11:05 So now, a new outfit is pretty much just ONE LINE OF TEXT. And every
      person in the town is just one of these three bodies with a different
      configuration, which is how I ended up with 34 different towns people.
11:40 To get around, just like the lanes for the cars, there's an invisible map
      of EVERY SIDEWALK, CROSSWALK, AND DOORWAY in town.

## Chapter 8: Implementing crime and police
12:48 Every crime is worth a certain amount of points, and the more points you
      rack up, the more stars you get. Punching a random civilian in front of
      someone is worth 12 points, which is just enough for one star.
13:04 At one star, a cop pulls up and runs at you. If you just stand there and
      take it, he'll arrest you. But the more stars you get, the less grace
      they'll have.
13:21 A gun has to point at whatever it's aiming at, but you can't just rotate a
      pixel art sprite with this camera angle. So FOR EACH OF THE BODY TYPES I
      had to make 16 DIRECTIONS where the gun could be pointing.
13:51 If you stay out of their sight for long enough, these stars begin blinking
      and eventually go away. I added a SIXTH STAR - once you hit six, the cops
      never stop looking for you.

## Chapter 10: Atmosphere and world cycles
15:11 The game has a clock going at all times and a full day lasts about 20
      minutes.
15:31 I wanted the nighttime to look beautiful too, using lights throughout the
      map. So there's a lot of street lamps scattered around.

## Chapter 11: Mission system and conclusion
16:29 I added Brian. The first mission is collect rent from some guy who's not
      paying up. You knock on his door and he takes off in his ice cream truck,
      so you chase him down and ram into the van until he gives up.
16:54 The next mission: pick up a load of powdered sugar at the trailer park and
      bring it to the sea plane off the end of the pier, then fly it across the
      island to drop it on a drop spot on the beach. SINCE THE PACKAGE KEEPS
      SOME OF THE PLANE SPEED WHEN YOU DROP IT, YOU HAVE TO LET GO A LITTLE
      EARLY, so there's a tiny bit of skill involved.
