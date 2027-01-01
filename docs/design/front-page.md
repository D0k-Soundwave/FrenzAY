# Front page (UIX-046, 1 January 2027)

The page {app} opens on, unless Remember my choice is on. Board desktop-221 (drawn from this note; approved by the design side under QAL-092, as it follows the Start screen's approved boards).

## Order on opening
1. Unsaved work: the restore offer, as today, always first.
2. Remember my choice on: go straight to the way last picked (the tracker with the last song, or Choices).
3. Otherwise the front page.

## Layout (desktop 1440 x 900; tablet 1024 x 768 the same, stacked if narrower than the two cards need)
- Title `front.title` at the top, the app's icon beside it, as on the Start screen.
- Two large cards side by side, equal width, centred, each with a title, one line under it and hover help:
  - left, the main action colour: `front.tracker` / `front.tracker.sub`. Opens Pro's tracker (the Classic layout) with the last song where it was left, or an empty song.
  - right, the normal card colour: `front.choices` / `front.choices.sub`. Opens Choices.
- Under the cards, centred: the tick `front.remember` (shared 18 x 18 tick), off to begin with.
- Nothing else on the page. Keyboard: Tab order tracker, Choices, tick; Enter on a card picks it.

## Choices
Today's Start screen, with the first-visit question (`start-choice.*`: "How do you like to work?", its three ways) at the top as its first row, so a first-ever visitor sees one page, not two. Skip goes.

## Remember my choice
An app setting (UIX-040), also in Settings > Look as `settings.front.remember`. It remembers which card was picked last. File > Start page always shows the front page. A complete reset turns it off.
