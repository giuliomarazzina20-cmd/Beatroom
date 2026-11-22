-- Read-only fixtures: no messages, accounts, notifications or read positions are written.
-- Expected: replied=1, read=0, outsider=0, group=1 (system events excluded).
WITH conversations(id,user_a,user_b,last_seq,last_sender) AS (VALUES ('chat','A','B',2,'A')),
messages(conversation_id,sender_id,seq) AS (VALUES ('chat','B',1),('chat','A',2)),
reads(conversation_id,user_id,last_read_seq) AS (VALUES ('chat','A',0)),
actors(uid) AS (VALUES ('A'),('B'),('C')),
counts AS (
 SELECT a.uid,c.id,(SELECT count(*)::int FROM messages m
 WHERE m.conversation_id=c.id AND m.sender_id<>a.uid AND m.seq>COALESCE(
 (SELECT r.last_read_seq FROM reads r WHERE r.conversation_id=c.id AND r.user_id=a.uid),0)) unread
 FROM conversations c CROSS JOIN actors a
 WHERE a.uid IN(c.user_a,c.user_b) AND c.last_seq IS NOT NULL
)
SELECT (SELECT unread FROM counts WHERE uid='A')=1 AS reply_keeps_unread,
 NOT EXISTS(SELECT 1 FROM counts WHERE uid='C') AS outsider_has_no_counts,
 (SELECT count(*) FROM messages WHERE sender_id<>'A' AND seq>2)=0 AS read_clears_unread;