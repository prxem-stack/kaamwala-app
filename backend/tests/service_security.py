from password_security import PasswordSecurity
class ServiceSecurity(PasswordSecurity):
    def test_service_lifecycle(self):
        body = dict(category_id='plumber', description='Plumbing and tap repair', rate=500, city='Patna', area='Kankarbagh', photos=[])
        self.call('POST', '/services', 0, status=403, json=body)
        self.call('POST', '/services', 1, status=422, json=dict(body, rate=-1))
        self.call('POST', '/services', 1, status=403, json=dict(body, photos=['/api/files/not-mine']))
        row = self.call('POST', '/services', 1, json=body).json()
        self.assertIn(row['id'], [r['id'] for r in self.call('GET', '/services', 0).json()])
        self.call('DELETE', '/services/'+row['id'], 2, status=404)
        customer = self.accounts[0]['user']['id']
        worker = self.accounts[1]['user']['id']
        self.call('PUT', f'/users/{customer}/blocks/{worker}', 0)
        self.assertNotIn(row['id'], [r['id'] for r in self.call('GET', '/services', 0).json()])
        self.call('DELETE', f'/users/{customer}/blocks/{worker}', 0)
        self.assertIn(row['id'], [r['id'] for r in self.call('GET', '/services', 0).json()])
        self.call('DELETE', '/services/'+row['id'], 1)
        self.assertNotIn(row['id'], [r['id'] for r in self.call('GET','/services',0).json()])
