"""Collect reachability and TCP connect times for explicitly configured services."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import socket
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
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) and item[k].strip()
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
        sample = probe(service)
        sample['time'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        results.append({'name': key[0], 'host': key[1], 'port': key[2],
                        'samples': history.get(key, [])[-59:] + [sample]})
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=Path('services.example.json'))
    parser.add_argument('--out', type=Path, default=Path('snapshot.json'))
    parser.add_argument('--interval', type=int, default=30, help='seconds between rounds, minimum 5')
    parser.add_argument('--once', action='store_true')
    args = parser.parse_args()
    if args.interval < 5 or args.out.resolve() == args.config.resolve():
        parser.error('Use an interval of 5+ seconds and a separate output file.')
    try:
        services = validate(json.loads(args.config.read_text(encoding='utf-8-sig')))
        results = json.loads(args.out.read_text(encoding='utf-8')) if args.out.exists() else []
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


if __name__ == '__main__':
    main()
