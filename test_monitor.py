import socket
import unittest
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from monitor import check, collect, validate, dashboard


class MonitorTests(unittest.TestCase):
    def setUp(self):
        self.service = {'name': 'Local', 'host': '127.0.0.1', 'port': 8000}

    def test_loopback_open_then_closed(self):
        with socket.socket() as server:
            server.bind(('127.0.0.1', 0))
            server.listen(1)
            self.service['port'] = server.getsockname()[1]
            self.assertIsNotNone(check(self.service)['ms'])
            conn, _ = server.accept()
            conn.close()
        self.assertIsNotNone(check(self.service, timeout=0.5)['error'])

    def test_retention_and_endpoint_change(self):
        results = []
        for ms in range(70):
            results = collect([self.service], results, lambda _: {'ms': ms, 'error': None})
        self.assertEqual([s['ms'] for s in results[0]['samples']], list(range(10, 70)))
        self.service['port'] = 8010
        results = collect([self.service], results, lambda _: {'ms': None, 'error': 'TimeoutError'})
        self.assertEqual(len(results[0]['samples']), 1)

    def test_invalid_config(self):
        for config in ([], [self.service, self.service], [{**self.service, 'port': 0}], [{}]):
            with self.assertRaises(ValueError):
                validate(config)

    def test_outage_start_survives_window_and_resets_after_recovery(self):
        first = '2026-01-01T00:00:00+00:00'
        results = [{**self.service, 'samples': [{'time': first, 'ms': None, 'error': 'TimeoutError'}]}]
        def failure(_):
            return {'ms': None, 'error': 'TimeoutError'}
        for _ in range(65):
            results = collect([self.service], results, failure)
        self.assertEqual(results[0]['samples'][0]['outageSince'], first)
        results = collect([self.service], results, lambda _: {'ms': 1, 'error': None})
        last = collect([self.service], results, failure)[0]['samples'][-1]
        self.assertEqual(last['outageSince'], last['time'])

    def test_read_only_viewer(self):
        with TemporaryDirectory() as folder:
            file = Path(folder) / 'checks.json'
            file.write_text('[]')
            server = dashboard(file, 0)
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                for url, code in [('/', 200), ('/app.js', 200), ('/snapshot.json', 200),
                                  ('/.git/config', 404), ('/services.json', 404), ('/../checks.json', 404)]:
                    client = HTTPConnection(*server.server_address, timeout=3)
                    client.request('GET', url)
                    response = client.getresponse()
                    self.assertEqual(response.status, code)
                    body = response.read()
                    if url == '/snapshot.json':
                        self.assertEqual(body, b'[]')
                        self.assertEqual(response.getheader('Cache-Control'), 'no-store')
                    client.close()
            finally:
                server.shutdown()
                server.server_close()
