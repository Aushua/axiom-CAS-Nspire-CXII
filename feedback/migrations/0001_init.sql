-- SPDX-License-Identifier: GPL-3.0-or-later
-- The feedback board's tables (D1). `author` and `voter` hold the SHA-256 of a
-- browser's random id (shared/names.ts), or 'axiom' for the maintainer; never
-- the id itself, an address or anything else about the person.

CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  status_at INTEGER,
  dup_of INTEGER REFERENCES posts(id) ON DELETE SET NULL,
  pos REAL NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX comments_post ON comments(post_id);

CREATE TABLE votes (
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  voter TEXT NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY (post_id, voter)
);

-- Attachments: the bytes are in R2 under `key`; deleting a post or comment deletes these rows,
-- and the Worker deletes the R2 objects first.
CREATE TABLE files (
  key TEXT PRIMARY KEY,
  post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  comment_id INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL
);
CREATE INDEX files_post ON files(post_id);
