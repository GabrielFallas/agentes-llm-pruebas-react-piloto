"""Linea base: perfil estatico de aserciones (mismas expresiones regulares que resumen-v3.mjs) aplicado a las pruebas
escritas por humanos en MesaFacil en el commit fijado. Componente = frontend/src/pages/*.test.tsx; E2E = e2e/*.spec.ts.
Uso: python -I scripts/linea-base-aserciones.py <ruta del repositorio de MesaFacil> [commit]"""
import re, subprocess, sys

repo = sys.argv[1]
commit = sys.argv[2] if len(sys.argv) > 2 else '6cfe042'


def git(*a):
    return subprocess.run(['git', '-C', repo, *a], capture_output=True).stdout.decode('utf-8', 'replace')


cuenta = lambda r, s: len(re.findall(r, s))
archivos = git('ls-tree', '-r', '--name-only', commit).split('\n')
grupos = {'componente': [f for f in archivos if re.match(r'frontend/src/pages/[^/]+\.test\.tsx$', f)],
          'e2e': [f for f in archivos if re.match(r'e2e/[^/]+\.spec\.ts$', f)]}
for nombre, fs in grupos.items():
    casos = expects = exist = mocks = acc = css = taut = 0
    for f in fs:
        s = git('show', f'{commit}:{f}')
        casos += (cuenta(r'\b(it|test)(\.only|\.skip)?\s*\(', s)
                  - cuenta(r'test\.(describe|beforeEach|afterEach|beforeAll|afterAll|use|step)\s*\(', s))
        expects += cuenta(r'\bexpect\s*\(', s)
        exist += cuenta(r'\.(toBeInTheDocument|toBeVisible|toBeTruthy|toBeDefined)\s*\(', s)
        mocks += cuenta(r'toHaveBeenCalled(With|Times)?', s)
        acc += cuenta(r'getByRole|getByLabel(Text)?|getByText|getByPlaceholder', s)
        css += cuenta(r"querySelector|locator\(\s*['\"`][.#\[]|\.className|getByTestId|data-testid", s)
        taut += cuenta(r'expect\(\s*(true|false|\d+|\'[^\']*\'|"[^"]*")\s*\)\.(toBe|toEqual)\(\s*\1\s*\)', s)
    print(f'{nombre}: archivos={len(fs)} casos={casos} expects={expects} existencia={exist} '
          f'({100 * exist / expects:.1f} %) aserciones/caso={expects / casos:.1f} '
          f'mocks={mocks} tautologicas={taut} accesibles={acc} css/testid={css}')
