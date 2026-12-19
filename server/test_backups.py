import unittest
from unittest.mock import Mock, patch
from backups import PrivateBackups, StorageFailure

class Tests(unittest.TestCase):
    def setUp(self):
        self.client = Mock()
        self.client.get_bucket.return_value = {"public": False}
        self.bucket = self.client.from_.return_value
        self.a = PrivateBackups("alice", self.client)

    def test_isolation(self):
        b = PrivateBackups("bob", self.client)
        files = {}
        def upload(path, data, file_options):
            self.assertEqual(file_options["upsert"], "true")
            files[path] = data
        self.bucket.upload.side_effect = upload
        self.bucket.download.side_effect = files.__getitem__
        self.a.save(b"old")
        b.save(b"other")
        self.a.save(b"new")
        self.assertEqual(self.a.read(), b"new")
        self.assertEqual(b.read(), b"other")
        self.a.remove()
        self.bucket.remove.assert_called_once_with([self.a.path])

    def test_public(self):
        self.client.get_bucket.return_value = {"public": True}
        with self.assertRaises(StorageFailure):
            PrivateBackups("alice", self.client)

    def test_delete_failure(self):
        self.bucket.remove.side_effect = TimeoutError()
        with self.assertRaises(StorageFailure):
            self.a.remove()

    @patch.dict("os.environ", {}, clear=True)
    def test_no_credentials(self):
        with self.assertRaises(StorageFailure):
            PrivateBackups("alice")

if __name__ == "__main__":
    unittest.main()
