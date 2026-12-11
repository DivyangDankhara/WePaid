-- Member colour 2 moves from #eb6834 to a burnt orange, #b9480f: the old one was almost the brand
-- orange (#ef6c22), so that member's avatar read as part of the app. Existing members follow.
-- Backward compatible: the previous release accepts any #rrggbb colour.
UPDATE `members` SET `color` = '#b9480f' WHERE lower(`color`) = '#eb6834';
