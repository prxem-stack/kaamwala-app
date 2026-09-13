from password_security import PasswordSecurity
class InboxSecurity(PasswordSecurity):
 def test_private_inbox(self):
  p=self.post(); c=self.accounts[0]['user']['id']; w=self.accounts[1]['user']['id']
  self.call('GET','/conversations',status=401)
  self.call('POST','/messages',1,json={'post_id':p['id'],'from_user_id':w,'to_user_id':c,'text':'Can help today'})
  rows=self.call('GET','/conversations',0).json();self.assertEqual(len(rows),1);self.assertEqual(rows[0]['peer_id'],w)
  self.assertEqual(self.call('GET','/conversations',2).json(),[])
  self.call('POST','/messages',0,json={'post_id':p['id'],'from_user_id':c,'to_user_id':w,'text':'Please share price'})
  rows=self.call('GET','/conversations',0).json();self.assertEqual(len(rows),1);self.assertEqual(rows[0]['last_message'],'Please share price')
  self.call('PUT',f'/users/{c}/blocks/{w}',0)
  self.assertEqual(self.call('GET','/conversations',0).json(),[])
