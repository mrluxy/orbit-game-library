import unittest
from datetime import datetime, timezone
from read_source_stats import badge_urls, safe_badge, parse_ocr, consensus, check_png, candidate_queue, record

SAMPLE="Example game\nFiles: 10 (15.00GB) Seeds: 2,178 Peers: 6,149 Completed: 4,270\nInfo from 10 trackers 84 minutes ago [kitty-kode] TORRENT-STATS INFO"
URL="https://torrent-stats.info/abc/123.png"

class OCRTests(unittest.TestCase):
    def test_strict_counts(self):
        self.assertEqual(parse_ocr(SAMPLE),{"seeds":2178,"peers":6149,"completed":4270,"trackers":10,"ageSeconds":5040})
        for bad in [SAMPLE.replace("4,270","4,27"),SAMPLE.replace("Completed:","Compleled:"),SAMPLE.replace("10 trackers","0 trackers"),SAMPLE.replace("84 minutes","31 days"),SAMPLE+SAMPLE]:
            self.assertIsNone(parse_ocr(bad),bad)
    def test_consensus(self):
        a=parse_ocr(SAMPLE)
        self.assertEqual(consensus([a,a,a]),a)
        self.assertIsNone(consensus([a,a,{**a,"completed":4278}]))
        self.assertIsNone(consensus([None,a,a]))
    def test_image_allowlist(self):
        self.assertEqual(badge_urls(f'<img src="{URL}"><img data-src="{URL}"><a href="https://torrent-stats.info/ab/b.png">link</a>'),[URL])
        for url in ["http://torrent-stats.info/abc/123.png","https://torrent-stats.info.evil/abc/123.png","https://torrent-stats.info/abc/123.png?z=x","https://torrent-stats.info/abc/123.torrent","https://foo@torrent-stats.info/abc/123.png"]:
            self.assertIsNone(safe_badge(url))
    def test_reject_invalid_binary(self):
        with self.assertRaises(ValueError):check_png(b'not an image')
    def test_queue_and_ambiguous(self):
        dt=datetime.now(timezone.utc);p={"id":1,"modified":"2026-12-24"}
        self.assertEqual(candidate_queue([p],{},dt,1),[p])
        self.assertEqual(record(p,None,[],lambda _:self.fail("never fetch"),dt)["status"],"no_badge")
        self.assertEqual(record(p,None,[URL,URL+"x"],lambda _:self.fail("never fetch"),dt)["status"],"multiple_badges")
    def test_stale_data_not_reassigned(self):
        dt=datetime.now(timezone.utc);p={"id":1,"modified":"2026-12-24"}
        r=record(p,None,[URL],lambda _:parse_ocr(SAMPLE),dt)
        old=record(p,r,[URL],lambda _:None,dt)
        self.assertNotIn("sample",old)
        changed=record({"id":1,"modified":"new"},r,[URL],lambda _:None,dt)
        self.assertNotIn("sample",changed)
        self.assertNotIn("sample",record(p,r,["https://torrent-stats.info/abc/456.png"],lambda _:None,dt))

if __name__=="__main__":unittest.main()
