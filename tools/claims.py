# DID THE COMMIT DO WHAT ITS MESSAGE SAYS?
#
# Two commits here did not, and both read perfectly well:
#
#   f42374c  described a traffic fix in detail. tools/sweep.py had reverted it out from under
#            the commit with `git checkout --`, and the commit contained no src change at all.
#   248d976  said a lesson was recorded for the next person. A silently skipped replace meant
#            AGENTS.md was never touched. It did not name the file, so nothing could tell.
#
# The first version of this script flagged commits that NAME a file they do not touch. It found
# five, all of them harmless references ("Step 2 of PLAN.md"), and neither of the two above -
# because neither named a file. A tool that misses both cases it was written for is worse than no
# tool, so these are the two rules that actually catch them.
#
# WHAT IT ACTUALLY CATCHES, measured over all 100 commits rather than hoped for: one true
# positive (f42374c), two false ones - a docs commit whose prose tripped the fix-words, and a
# commit where "the lesson" meant the coach's in-game lesson and not a note to anybody. And it
# does NOT catch 248d976, because there was nothing to catch: that message never claimed to write
# to AGENTS.md. The edit was lost silently and the commit simply went out without it. Only the
# assert in the edit script can catch that one, which is why the edits assert now.
#
#   python3 tools/claims.py [how-many-commits]
import subprocess, re, sys

n = sys.argv[1] if len(sys.argv) > 1 else '60'
heads = subprocess.run(['git', 'log', '-n', n, '--format=%H'], capture_output=True, text=True).stdout.split()

# "I changed how the game behaves" - said about the game, not about the suite
FIXED = re.compile(r'\b(fixed|fix now|no longer|now (?:stops|starts|keeps|refuses|asks|turns|pushes|holds|parts)'
                   r'|-> 0\b|is re-applied|rebalanced|now serves)\b', re.I)
# the things the GAME has, as opposed to the things the workshop has
GAME = re.compile(r'\b(car|cars|traffic|police|player|town|street|road|pedestrian|walker|siren|engine|'
                  r'HUD|minimap|sprint|chase|delivery|drop|garage|coach|phone|thumb|headlight|lamp|'
                  r'window|sea|water|shore|wreck|crash|shunt|star|wanted|money|save|game)\b', re.I)

# "I wrote it down for the next person"
# "I wrote it down for the next person". NOT "the lesson", which produced every false positive
# this rule has ever had - three in 217 commits, nil true. This file's own header predicted one:
# "a commit where 'the lesson' meant the coach's in-game lesson and not a note to anybody". A
# lesson can be encoded in a tool or taught by the game; only a phrase about WRITING implies a
# document. The rule above was tightened this morning for crying wolf eleven times in forty-five;
# this one was doing the same quietly enough that nobody had counted.
WROTE = re.compile(r'\b(written into the docs|write(?:s|n)? down|recorded (?:in|for)|a note|notes go in|'
                   r'documented|for the next (?:person|agent))\b', re.I)

bad = 0
for h in heads:
    msg = subprocess.run(['git', 'log', '-1', '--format=%B', h], capture_output=True, text=True).stdout
    files = subprocess.run(['git', 'show', '--stat', '--format=', '--name-only', h],
                           capture_output=True, text=True).stdout.split()
    src = [f for f in files if f.startswith('src/')]
    docs = [f for f in files if f.endswith('.md')]
    subject = msg.strip().split('\n')[0][:58]
    why = []
    # A FIX-WORD ALONE IS NOT A CLAIM ABOUT THE GAME. The first rule here flagged any commit
    # using "fixed" or "no longer" without a src/ change, which was fine while the work WAS the
    # game. Over a day spent mostly on the suite it fired 11 times in 45, every one of them a
    # tools or docs fix correctly described - no true positives at all. A tool that cries wolf
    # that often is a tool nobody reads, which this file's own header says is worse than none.
    #
    # So the fix-word has to share a PARAGRAPH with something from the game. f42374c, the commit
    # this script exists for, says "traffic drove through itself" and is still caught.
    #
    # (This said LINE until the paragraph fix below was made and the old sentence left sitting
    # two lines above the new one, contradicting it, in the file whose whole job is noticing when
    # a message and its diff disagree.)
    # BY PARAGRAPH, NOT BY LINE. The first attempt at this required the fix-word and the game
    # word on one line, and stopped catching f42374c - the commit this script was written for -
    # because its prose wraps: "A car / following a slower one ... It / now starts lifting off".
    # Subject and verb land on different lines in any wrapped message. Paragraphs survive that.
    paras = [p for p in msg.split('\n\n') if FIXED.search(p) and GAME.search(p)]
    if paras and not src:
        why.append('claims the game changed, no src/ in the diff: ' +
                   ' '.join(paras[0].split())[:50])
    if WROTE.search(msg) and not docs: why.append('claims it wrote something down, no .md in the diff')
    if not why: continue
    print('  %s  %s' % (h[:7], subject))
    for w in why: print('        %s' % w)
    bad += 1
print()
print('%s commits checked, %d whose message outruns their diff' % (len(heads), bad))
sys.exit(1 if bad else 0)
