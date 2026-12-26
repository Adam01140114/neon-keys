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
# "I wrote it down for the next person"
WROTE = re.compile(r'\b(written into the docs|write(?:s|n)? down|recorded (?:in|for)|the lesson|a note|notes go in|'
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
    if FIXED.search(msg) and not src: why.append('claims the game changed, no src/ in the diff')
    if WROTE.search(msg) and not docs: why.append('claims it wrote something down, no .md in the diff')
    if not why: continue
    print('  %s  %s' % (h[:7], subject))
    for w in why: print('        %s' % w)
    bad += 1
print()
print('%s commits checked, %d whose message outruns their diff' % (len(heads), bad))
sys.exit(1 if bad else 0)
