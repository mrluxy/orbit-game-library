import unittest
from fetch_upcoming_games import choose,steam_image,excerpt
class MatchTests(unittest.TestCase):
    def test_exact_version_no_guess(self):
        items=[{'id':1,'name':'Example'},{'id':2,'name':'Example 2'}]
        self.assertEqual(choose('Example, v1.2',items),(items[0],'exact'))
        self.assertIsNone(choose('Example 3',items))
        self.assertIsNone(choose('Example (Switch 2)',items))
        self.assertIsNone(choose('Example: New DLC',items))
        self.assertIsNone(choose('Example',[*items,{'id':3,'name':'Example'}]))
    def test_edition_fallback_explicit(self):
        self.assertEqual(choose('Example: Gold Edition',[{'id':1,'name':'Example'}]),({'id':1,'name':'Example'},'base'))
    def test_still_asset_and_excerpt(self):
        url='https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg?t=1'
        self.assertEqual(steam_image(url,1),url)
        self.assertIsNone(steam_image(url,2))
        self.assertIsNone(steam_image(url.replace('.jpg','.mp4'),1))
        self.assertLessEqual(len(excerpt(' '.join(['word']*40)).split()),25)
if __name__=='__main__':unittest.main()
