import subprocess, os
os.chdir('/Users/platnm/Documents/NeonKeys')
MUT = [
 ('the player cannot steer',        'src/car.js',    'c.a +=',                        'c.a += 0 *'),
 ('the throttle does nothing',      'src/car.js',    'if (gas) c.v += DRIVE.power',   'if (gas) c.v += 0 * DRIVE.power'),
 ('a chase never pays out',         'src/crime.js',  'const paid = 150 * g.peak',     'const paid = 0 * g.peak'),
 ('upgrades are ignored',           'src/garage.js', 'export function applyUpgrades(levels, bodyKey = \'hatch\') {',
                                                      'export function applyUpgrades(levels, bodyKey = \'hatch\') {\n  levels = { engine: 0, tyres: 0, plating: 0 }'),
 ('every job drops in one place',   'src/jobs.js',   'o.drop = dropPoint(who.x, who.z,', 'o.drop = dropPoint(0, 0,'),
]
def go(label, path, old, new):
    s = open(path).read()
    if old not in s: return print(f'  {"?":9} {label:34} pattern not present')
    open(path,'w').write(s.replace(old, new, 1))
    p = subprocess.run(['npm','run','check'], capture_output=True, text=True)
    subprocess.run(['git','checkout','--',path])
    if p.returncode == 0: print(f'  {"SURVIVED":9} {label:34}')
    else:
        f = [l for l in p.stdout.split('\n') if l.startswith('FAIL')]
        print(f'  {"caught":9} {label:34} {f[0][4:].strip()[:52] if f else ""}')
for m in MUT: go(*m)
