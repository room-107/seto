-- 짧은 공유 링크. 번호는 stack의 해시에서 나온다. 누가 만들었는지는 두지 않는다.
CREATE TABLE shares (
	id TEXT PRIMARY KEY,
	stack TEXT NOT NULL,
	created_on TEXT NOT NULL DEFAULT (date('now'))
);
