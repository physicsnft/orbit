import io
import json
from unittest import TestCase
from unittest.mock import patch
import start


class OrbitTest(TestCase):
    def test_graph(self):
        graph = json.loads((start.PUBLIC / 'data.json').read_text())['airports']
        self.assertGreater(len(graph), 2000)
        for airport in graph.values():
            self.assertTrue(graph.keys() >= airport['to'].keys())
        self.assertTrue(graph['VIE']['to'].keys() & graph['JFK']['to'].keys())

    def test_lookup(self):
        flight = dict(departure={'iata':'VIE','scheduled':'2026-12-20T12:20:00+01:00'},
                      arrival={'iata':'ARN'}, flight={'iata':'OS965'},
                      airline={'name':'Austrian'}, flight_status='scheduled')
        unrelated = dict(flight, arrival={'iata':'JFK'})
        body = json.dumps({'data':[flight, unrelated]}).encode()
        with patch('start.urlopen', return_value=io.BytesIO(body)) as request:
            rows = start.current_flights('VIE', 'ARN', 'test-only')
        self.assertIn('dep_iata=VIE&arr_iata=ARN', request.call_args.args[0].full_url)
        self.assertEqual([row['number'] for row in rows], ['OS965'])
        self.assertNotIn('test-only', json.dumps(rows))

    def test_timetable_without_key(self):
        response = io.BytesIO(b'<div class="flight">Tue</div>')
        response.geturl = lambda: 'https://whatflieswhere.com/from/grz/to/fra'
        with patch('start.urlopen', return_value=response) as request:
            data = start.timetable('GRZ', 'FRA')
        self.assertEqual(request.call_args.args[0].full_url, response.geturl())
        self.assertFalse(data['overview'])
        self.assertIn('Tue', data['html'])

    def test_overview_redirect(self):
        response = io.BytesIO(b'<a class="cell">Berlin</a>')
        response.geturl = lambda: 'https://whatflieswhere.com/from/grz'
        with patch('start.urlopen', return_value=response):
            self.assertTrue(start.timetable('GRZ', 'BER')['overview'])

    def test_calendar_merges_dates_without_filling_gaps(self):
        flight = dict(dep='10:00', arr='14:00', airline='Example', number='EX 123',
                      mask={'2027-02':'100000000000001'})
        other = dict(flight, mask={'2027-02':'1000000000000000000001'})
        html = '<script id="schedule-calendar-lines" type="application/json">' + json.dumps(
            [flight, other, {}, None]) + '</script>'
        rows = start.calendar_rows(html)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['dates'], ['2027-02-01','2027-02-15','2027-02-22'])
        self.assertEqual(start.calendar_rows('<html>Overview</html>'), [])

    def test_calendar_rejects_wrong_route(self):
        response = io.BytesIO(b'')
        response.geturl = lambda: 'https://zbordirect.com/en/tools/schedule/AAA/CCC'
        with patch('start.urlopen', return_value=response):
            self.assertEqual(start.alternative('AAA', 'BBB'), [])
