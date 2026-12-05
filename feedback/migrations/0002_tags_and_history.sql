-- SPDX-License-Identifier: GPL-3.0-or-later
-- Posts get a tag (bug, feature or question), and a post's history: each change of status, title,
-- description or tag, shown in its discussion like GitHub's timeline. Posts made before tags were
-- all feature requests.

ALTER TABLE posts ADD COLUMN tag TEXT NOT NULL DEFAULT 'feature';

-- `actor` is a hashed browser id or 'axiom', as in posts.author. `old` and `new` hold the status,
-- title or tag before and after; a description edit keeps neither, so an edit can take text away for good.
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL,
  old TEXT,
  new TEXT,
  created INTEGER NOT NULL
);
CREATE INDEX events_post ON events(post_id);
