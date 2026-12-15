"""Offline privacy and installer inspection. Never execute application code or publish."""
import argparse
import hashlib
import json
import re
import stat
import subprocess
from pathlib import Path
from zipfile import ZipFile


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def git(*args):
    return subprocess.check_output(['git', *args])


def paths(*args):
    return {x.decode() for x in git(*args, '-z').split(b'\0') if x}


forbidden = re.compile(
    r'(^|/)(\.git|\.env(\..*)?|\.codex|node_modules|aicache\.md|logs|tmp|temp|'
    r'playwright-report|test-results|\.auth|.*browser.profile|chrome-user-data|'
    r'cache.?storage|indexeddb|storage.?state[^/]*|codex.clipboard[^/]*)(/|$)|'
    r'\.(sqlite3?|db|bak|log|har|trace|key|pem|crt|cer|pfx|p12|zip|webm|pcap)$', re.I)
patterns = {
    'key': rb'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----',
    'token': rb'\b(?:gh[pousr]_|github_pat_|sk-proj-|xox[bpaor]-|cfat_|cfut_)[\w-]{15,}|\b(?:AKIA|ASIA)[A-Z0-9]{16}|\bAIza[\w-]{35}|\b\d{8,12}:[\w-]{35}\b',
    'header': rb'\b(?:Bearer|Basic)\s+[A-Za-z0-9_./+=-]{16,}|\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{16,}',
    'credential': rb'''(?:cookie|authorization|session(?:[_-]?(?:id|token))?|api[_-]?(?:key|token)|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|secret|token)["']?\s*[:=]\s*["'][a-z0-9_+./=-]{20,}["']''',
    # A literal NUL terminates a field; never join separate PNG text chunks into a URL.
    'credentials in URL': rb'''(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://[^\x00-\x20/:'"<>]+:[^\x00-\x20@'"<>]+@''',
    'local profile': rb'''(?:[A-Z]:[\\/]+Users[\\/]+|/(?:Users|home)/)[^\s'"<>\\/]+''',
    'private capture': rb'codex[-]clipboard-|storageState[.]json|release-baseline[.]json',
}
signatures = [(key, re.compile(pattern, re.I)) for key, pattern in patterns.items()]


def inspect(data, label):
    for category, pattern in signatures:
        require(not pattern.search(data), f'Check {category}: {label}')


def source():
    files = paths('ls-files', '--cached', '--others', '--exclude-standard')
    files -= paths('ls-files', '--deleted')
    for name in sorted(files):
        path = Path(name)
        require(not forbidden.search(name) and path.is_file() and not path.is_symlink(),
                'Unexpected source input: ' + name)
        inspect(path.read_bytes(), name)
    staged = paths('diff', '--cached', '--name-only', '--diff-filter=ACMR')
    for name in sorted(staged):
        require(not forbidden.search(name), 'Unexpected staged path: ' + name)
        inspect(git('show', ':' + name), name)
    for flag in [[], ['--cached']]:
        inspect(git('diff', *flag, '--no-ext-diff', '--binary'), 'source diff')
    print(json.dumps({'files': len(files), 'staged': len(staged)}))


def notes_hash(raw):
    body = raw.decode('utf-8').replace('\r\n', '\n').replace('\r', '\n').removesuffix('\n')
    require(bool(body.strip()) and not body.startswith('\ufeff'), 'Empty or BOM-prefixed notes')
    return sha(body.encode())


def installer(args):
    archive = args.zip
    raw = archive.read_bytes()
    digest = sha(raw)
    require(not args.sha or digest == args.sha.lower(), 'Approved SHA-256 mismatch')
    require(not args.size or len(raw) == args.size, 'Approved size mismatch')
    inspect(raw, 'raw ZIP')
    manifest = json.loads(Path('komari-theme.json').read_bytes())
    version = manifest['version']
    require(re.fullmatch(r'\d+\.\d+\.\d+', version) and
            version == json.loads(Path('package.json').read_bytes())['version'] and
            manifest['name'] == 'Komari Glassmorphism Plus' and
            manifest['author'] == 'VoyagerProbe' and manifest['short'] == 'glassmorphism-plus' and
            manifest['description'] == 'Enhanced Komari Glassmorphism based on sanrokamlan’s original.' and
            manifest['url'] == 'https://github.com/VoyagerProbe/Glassmorphism-Plus' and
            manifest['preview'] == 'preview.png' and
            archive.name == f'Glassmorphism-Plus-release-{version}.zip', 'Identity mismatch')
    inputs = {'komari-theme.json': Path('komari-theme.json'), 'LICENSE': Path('LICENSE'),
              'preview.png': Path('docs/preview.png')}
    for path in Path('public').rglob('*'):
        if path.is_file():
            inputs['dist/' + path.relative_to('public').as_posix()] = path
    if args.built:
        for path in Path('dist').rglob('*'):
            if path.is_file():
                name = path.as_posix()
                if name in inputs:
                    require(path.read_bytes() == inputs[name].read_bytes(), 'Changed runtime: ' + name)
                inputs[name] = path
    files, seen, refs = {}, set(), set()
    with ZipFile(archive) as pack:
        require(sum(e.file_size for e in pack.infolist()) <= 256 * 1024 * 1024, 'Oversized ZIP')
        for entry in pack.infolist():
            name = entry.filename
            key = name.removesuffix('/').casefold()
            require(name == entry.orig_filename and key not in seen and not entry.flag_bits & 1,
                    'Duplicate, truncated or encrypted entry')
            seen.add(key)
            parts = key.split('/')
            require(all(part and not part.startswith('.') and part == part.rstrip(' .')
                        and not re.search(r'[\\:\x00-\x1f]|^(?:aux|con|nul|prn|com\d|lpt\d)(?:\.|$)', part)
                        and part not in ('src', 'tests') for part in parts)
                    and not forbidden.search(name)
                    and (name in inputs or name.startswith('dist/'))
                    and stat.S_IFMT(entry.external_attr >> 16) in (0, stat.S_IFDIR if entry.is_dir() else stat.S_IFREG),
                    'Unsafe ZIP entry')
            data = pack.read(entry)  # also validates local header and CRC
            if entry.is_dir():
                require(not data and name.startswith('dist/'), 'Unexpected directory')
                continue
            if name in inputs:
                original = inputs[name]
                require(not original.is_symlink() and original.read_bytes() == data, 'Input mismatch: ' + name)
            else:
                require(not args.built and (name == 'dist/index.html' or name.startswith('dist/assets/')),
                        'Unexpected payload: ' + name)
            inspect(data, name)
            files[name] = data
            if name == 'dist/index.html':
                refs.update('dist' + v.decode() for v in re.findall(rb'(?:src|href)="(/assets/[^"?#]+\.(?:js|css))"', data))
            if name.startswith('dist/assets/') and name.endswith('.js'):
                refs.update('dist/assets/' + v.decode() for v in re.findall(
                    rb'''["'](?:\./|/?assets/)([\w.-]+-[\w-]{8}\.(?:css|js))["']''', data))
    require(set(inputs) <= files.keys() and {'dist/sw.js', 'dist/licenses/iconpark-apache-2.0.txt',
            'dist/index.html'} <= files.keys(), 'Incomplete installer')
    require(b'<script' in files['dist/index.html'] and refs and refs <= files.keys(), 'Missing entry or chunk')
    canonical = Path(f'src/release-notes/v{version}.md').read_bytes()
    body_sha = notes_hash(canonical)
    if args.notes:
        require(notes_hash(args.notes.read_bytes()) == body_sha, 'Release body differs from bundled source')
    text = canonical.decode().replace('\r\n', '\n').replace('\r', '\n').removesuffix('\n')
    literals = {text.encode(), json.dumps(text, ensure_ascii=False)[1:-1].encode()}
    require(any(literal in files[ref] for ref in refs if ref.endswith('.js') for literal in literals),
            'Current Markdown absent from referenced runtime code')
    if args.extract:
        args.extract.mkdir(exist_ok=False)
        for name, data in files.items():
            dest = args.extract / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open('xb') as output:
                output.write(data)
            require(dest.read_bytes() == data, 'Extraction mismatch')
    print(json.dumps({'version': version, 'files': len(files), 'references': len(refs),
                      'bytes': len(raw), 'sha256': digest, 'notesSha256': body_sha}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--zip', type=Path)
    parser.add_argument('--built', action='store_true', help='Compare every entry with this build')
    parser.add_argument('--sha')
    parser.add_argument('--size', type=int)
    parser.add_argument('--extract', type=Path)
    parser.add_argument('--notes', type=Path)
    options = parser.parse_args()
    if options.zip:
        installer(options)
    else:
        source()
    if options.notes:
        inspect(options.notes.read_bytes(), 'Release notes')
