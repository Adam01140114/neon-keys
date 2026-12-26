# TEST ONE MUTATION, SAFELY. The hand-rolled version of this loop has destroyed uncommitted work
# four times in one session: it restores each file with `git checkout --`, which does not know
# which changes are yours. sweep.py refuses to run on a dirty src/ for exactly that reason, and
# then I kept writing the loop out again in the terminal without the guard.
#
#   python3 tools/try.py                 the last mutation in the list
#   python3 tools/try.py police          every mutation whose label contains "police"
#
# Same refusal as the sweep: commit first.
import subprocess, re, os, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

dirty = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True).stdout.strip()
if dirty:
    print('the tree has uncommitted changes, and this would throw them away:\n')
    print('\n'.join('  ' + l for l in dirty.split('\n')))
    print('\nCommit them first. That is the whole point of this file existing.')
    sys.exit(2)

src = open('tools/sweep.py').read()
MUT = eval('[' + re.search(r'MUT = \[(.*?)\n\]', src, re.S).group(1) + '\n]')
want = sys.argv[1] if len(sys.argv) > 1 else None
picked = [m for m in MUT if want.lower() in m[0].lower()] if want else MUT[-1:]
if not picked:
    print('no mutation matching', repr(want)); sys.exit(2)

for mut in picked:
    label, path = mut[0], mut[1]
    pairs = mut[2] if len(mut) == 3 else [(mut[2], mut[3])]
    s = open(path).read()
    if any(o not in s for o, _ in pairs):
        print('  %-9s %s - pattern not present' % ('?', label)); continue
    for o, n in pairs: s = s.replace(o, n, 1)
    open(path, 'w').write(s)
    p = subprocess.run(['npm', 'run', 'check'], capture_output=True, text=True)
    subprocess.run(['git', 'checkout', '--', path])
    f = [l[4:].strip()[:50] for l in p.stdout.split('\n') if l.startswith('FAIL')]
    print('  %-9s %-44s %s' % ('caught' if f else 'SURVIVED', label[:44], '; '.join(f[:2])))
