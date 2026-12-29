import copy,json,unittest,importlib.util
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('candidate',ROOT/'scripts/r2-lisboa-project-originals-20261229.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class GuardTests(unittest.TestCase):
 def setUp(self):
  self.row=json.loads((ROOT/m.MANIFEST).read_text())['rows'][0]
  self.v=copy.deepcopy(self.row['variant']); self.t=copy.deepcopy(self.row['tier'])
 def test_accept_exact_active_owned_review(self):
  self.assertTrue(m.validate_selection(self.row,[{'placeId':self.row['placeId'],'src':self.row['path']}],[self.v],[self.t]))
 def test_reject_legacy_rights(self):
  self.v['license']=None
  with self.assertRaises(ValueError):m.validate_selection(self.row,[{'placeId':self.row['placeId'],'src':self.row['path']}],[self.v],[self.t])
 def test_reject_deactivated(self):
  with self.assertRaises(ValueError):m.validate_selection(self.row,[],[self.v],[self.t])
 def test_reject_changed_review(self):
  self.v['visualReview']['approved']=False
  with self.assertRaises(ValueError):m.validate_selection(self.row,[{'placeId':self.row['placeId'],'src':self.row['path']}],[self.v],[self.t])
 def test_reject_changed_gold(self):
  self.t['tier']='silver'
  with self.assertRaises(ValueError):m.validate_selection(self.row,[{'placeId':self.row['placeId'],'src':self.row['path']}],[self.v],[self.t])
 def test_reject_duplicate_active(self):
  a={'placeId':self.row['placeId'],'src':self.row['path']}
  with self.assertRaises(ValueError):m.validate_selection(self.row,[a,a],[self.v],[self.t])
 def test_later_additive_registry_allowed(self):
  a={'placeId':self.row['placeId'],'src':self.row['path']}
  self.assertTrue(m.validate_selection(self.row,[a,{'placeId':'unrelated','src':'unrelated'}],[self.v,{'placeId':'unrelated'}],[self.t,{'placeId':'unrelated'}]))
 def test_pinned_manifest_rejects_mutation(self):
  b=(ROOT/m.MANIFEST).read_bytes()
  with self.assertRaises(ValueError):m.parse_manifest(b+b' ')
if __name__=='__main__':unittest.main()
