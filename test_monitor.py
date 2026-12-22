import socket
import unittest
from monitor import check, collect, validate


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
