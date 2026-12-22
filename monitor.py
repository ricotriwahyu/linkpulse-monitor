"""Collect reachability and TCP connect times for explicitly configured services."""
import argparse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import socket
from threading import Thread
import time


def check(service, timeout=2):
    start = time.perf_counter()
    try:
        with socket.create_connection((service['host'], service['port']), timeout=timeout):
            elapsed = round((time.perf_counter() - start) * 1000, 2)
        return {'ms': elapsed, 'error': None}
    except OSError as exc:
        return {'ms': None, 'error': type(exc).__name__}


def validate(services):
    if not isinstance(services, list) or not 1 <= len(services) <= 12:
        raise ValueError('Configure 1 to 12 named services.')
    names = set()
    for item in services:
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) and item[k].strip() and len(item[k]) <= 255
                                                for k in ('name', 'host')):
            raise ValueError('A service requires a name and host.')
        if type(item.get('port')) is not int or not 1 <= item['port'] <= 65535:
            raise ValueError('Service port must be an integer between 1 and 65535.')
        if item['name'] in names:
            raise ValueError('Service names must be unique.')
        names.add(item['name'])
    return services


def collect(services, previous, probe=check):
    history = {(s['name'], s['host'], s['port']): s['samples'] for s in previous}
    results = []
    for service in services:
        key = service['name'], service['host'], service['port']
        past = history.get(key, [])
        sample = probe(service)
        sample['time'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        if sample['ms'] is None:
            # Carry the start across the rolling window, even after 60 failures.
            start = sample['time']
            for old in reversed(past):
                if old['ms'] is not None:
                    break
                start = old.get('outageSince', old['time'])
                if 'outageSince' in old:
                    break
            sample['outageSince'] = start
        results.append({'name': key[0], 'host': key[1], 'port': key[2],
                        'samples': past[-59:] + [sample]})
    return results


def dashboard(snapshot, port):
    """Read-only loopback viewer. Never expose the config or repository tree."""
    root = Path(__file__).resolve().parent
    files = {'/': (root / 'index.html', 'text/html'),
             '/style.css': (root / 'style.css', 'text/css'),
             '/app.js': (root / 'app.js', 'text/javascript'),
             '/snapshot.json': (snapshot, 'application/json')}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.headers.get('Host') != f'127.0.0.1:{self.server.server_port}':
                self.send_error(403)
                return
            if self.path not in files:
                self.send_error(404)
                return
            path, mime = files[self.path]
            try:
                body = path.read_bytes()
            except OSError:
                self.send_error(503)
                return
            self.send_response(200)
            self.send_header('Content-Type', mime + '; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('X-Frame-Options', 'DENY')
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    return ThreadingHTTPServer(('127.0.0.1', port), Handler)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=Path('services.example.json'))
    parser.add_argument('--out', type=Path, default=Path('snapshot.json'))
    parser.add_argument('--interval', type=int, default=30, help='seconds between rounds, minimum 5')
    parser.add_argument('--once', action='store_true')
    parser.add_argument('--serve', action='store_true', help='open a read-only loopback dashboard server')
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    if args.interval < 5 or args.out.resolve() == args.config.resolve():
        parser.error('Use an interval of 5+ seconds and a separate output file.')
    if (args.serve and args.once) or not 1 <= args.port <= 65535:
        parser.error('Use --serve without --once and a valid port (1–65535).')
    server = None
    try:
        services = validate(json.loads(args.config.read_text(encoding='utf-8-sig')))
        results = json.loads(args.out.read_text(encoding='utf-8')) if args.out.exists() else []
        if args.serve:
            server = dashboard(args.out, args.port)
            Thread(target=server.serve_forever, daemon=True).start()
            print(f'Dashboard: http://127.0.0.1:{args.port}/  (Ctrl+C to stop)', flush=True)
        while True:
            results = collect(services, results)
            temp = args.out.with_name(args.out.name + '.tmp')
            temp.write_text(json.dumps(results, indent=2), encoding='utf-8')
            temp.replace(args.out)
            print(' | '.join(f"{s['name']}: {s['samples'][-1]['error'] or 'OK'}" for s in results), flush=True)
            if args.once:
                return
            time.sleep(args.interval)
    except KeyboardInterrupt:
        return
    except (OSError, ValueError, TypeError, KeyError) as exc:
        parser.error(f'Check configuration and snapshot files: {exc}')
    finally:
        if server:
            server.shutdown()
            server.server_close()


if __name__ == '__main__':
    main()
