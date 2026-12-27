# TEST ONE MUTATION, SAFELY. The hand-rolled version of this loop has destroyed uncommitted work
# four times in one session: it restores each file with `git checkout --`, which does not know
# which changes are yours. sweep.py refuses to run on a dirty src/ for exactly that reason, and
# then I kept writing the loop out again in the terminal without the guard.
#
#   python3 tools/try.py                 the last mutation in the list
#   python3 tools/try.py police          every mutation whose label contains "police"
#   python3 tools/try.py police --expect "a police car is never tuned"
#                                        ...and say whether THAT check was one of the red ones
#
# Same refusal as the sweep: commit first.
import subprocess, re, os, sys

# THE SAME LOCK sweep.py takes - this rewrites a source file too, and a commit landing in that
# window captures a mutation while git reports a clean tree. See tools/hooks/pre-commit.
import atexit as _atexit, pathlib as _pathlib
_LOCK = _pathlib.Path(__file__).resolve().parent.parent / '.sweep-running'
_LOCK.write_text(str(os.getpid()))
_atexit.register(lambda: _LOCK.exists() and _LOCK.unlink())

os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

dirty = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True).stdout.strip()
if dirty:
    print('the tree has uncommitted changes, and this would throw them away:\n')
    print('\n'.join('  ' + l for l in dirty.split('\n')))
    print('\nCommit them first. That is the whole point of this file existing.')
    sys.exit(2)

src = open('tools/sweep.py').read()
MUT = eval('[' + re.search(r'MUT = \[(.*?)\n\]', src, re.S).group(1) + '\n]')
args = sys.argv[1:]
expect = None
if '--expect' in args:
    i = args.index('--expect'); expect = args[i + 1] if len(args) > i + 1 else None; del args[i:i + 2]
want = args[0] if args else None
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
    env = {**os.environ, 'NK_MUTATING': '1'}   # the anchor check stands down while this runs
    p = subprocess.run(['npm', 'run', 'check'], capture_output=True, text=True, env=env)
    subprocess.run(['git', 'checkout', '--', path])
    f = [l[4:].strip() for l in p.stdout.split('\n') if l.startswith('FAIL')]
    # A NON-ZERO EXIT IS NOT A CATCH. Two mutations in the sweep spent the whole project "caught"
    # by node's module loader - a syntax error and a duplicate export - with the suite never run.
    # sweep.py learned to say so; this did not, and it is the tool used while iterating.
    if p.returncode != 0 and not f:
        print('  %-9s %-44s the suite did not run - broken syntax, not a regression'
              % ('NO CHECK', label[:44])); continue
    # AND WHICH check went red matters. Testing a coach assertion today, the run came back caught
    # - by the anchor check, because the string I replaced is also a sweep anchor. The check I was
    # actually testing had sailed straight past. One FAIL line looks exactly like another.
    hit = [x for x in f if expect and expect.lower() in x.lower()]
    tag = 'SURVIVED' if not f else ('caught' if not expect else ('caught' if hit else 'WRONG CHECK'))
    note = '; '.join(x[:46] for x in f[:3]) or ''
    if expect and f and not hit:
        note = 'expected "%s", got: %s' % (expect[:30], note)
    print('  %-9s %-44s %s red  %s' % (tag, label[:44], len(f), note))
