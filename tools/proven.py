# WHICH CHECKS HAVE EVER BEEN SEEN TO FAIL? A check nobody has watched fail is a check that might
# assert nothing. This runs every deliberate regression in sweep.py, records which checks each
# one trips, and lists the checks no mutation has ever reached. No count is written down here:
# it said 47 for a long time while the sweep grew past a hundred, which is the exact failure the
# tool exists to catch, sitting in its own header.
import subprocess, re, os, sys

# THE SAME LOCK sweep.py takes - this rewrites a source file too, and a commit landing in that
# window captures a mutation while git reports a clean tree. See tools/hooks/pre-commit.
import atexit as _atexit, pathlib as _pathlib
_LOCK = _pathlib.Path(__file__).resolve().parent.parent / '.sweep-running'
_LOCK.write_text(str(os.getpid()))
_atexit.register(lambda: _LOCK.exists() and _LOCK.unlink())


# Usage: python3 tools/proven.py
# Takes a few minutes: it runs the whole suite once per mutation.
os.chdir('/Users/platnm/Documents/NeonKeys')
src = open('tools/sweep.py').read()
# the closing bracket goes on its OWN line: the captured text can end with a comment, and a `]`
# tacked onto the end of that line is commented out - which reads as "'[' was never closed".
MUT = eval('[' + re.search(r'MUT = \[(.*?)\n\]', src, re.S).group(1) + '\n]')
names = re.findall(r"check\('([^']+)'", open('tools/check.mjs').read())
tripped = {n: [] for n in names}
for mut in MUT:
    label, path = mut[0], mut[1]
    pairs = mut[2] if len(mut) == 3 else [(mut[2], mut[3])]
    s = open(path).read()
    if any(o not in s for o, _ in pairs): print('  ?  pattern gone:', label); continue
    for o, n in pairs: s = s.replace(o, n, 1)
    open(path, 'w').write(s)
    # NK_MUTATING, like the sweep: the anchor check reads the very anchors a mutation removes,
    # so without this it is recorded as tripped by every mutation in the list - which makes it
    # look like the best-proved check here while proving nothing.
    env = {**os.environ, 'NK_MUTATING': '1'}
    p = subprocess.run(['npm', 'run', 'check'], capture_output=True, text=True, env=env)
    subprocess.run(['git', 'checkout', '--', path])
    for line in p.stdout.split('\n'):
        if not line.startswith('FAIL'): continue
        for n in names:
            if line[4:].strip().startswith(n): tripped[n].append(label)
never = [n for n in names if not tripped[n]]
print('checks:', len(names), ' ever seen to fail:', len(names) - len(never))
print()
print('NEVER tripped by any of the %d mutations:' % len(MUT))
for n in never: print('  -', n)
