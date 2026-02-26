import sqlite3
conn = sqlite3.connect('imax.db')
conn.row_factory = sqlite3.Row
c = conn.cursor()

c.execute('SELECT COUNT(*) as cnt FROM conversations')
print('Conversations:', c.fetchone()['cnt'])

c.execute('SELECT COUNT(*) as cnt FROM messages')
print('Messages:', c.fetchone()['cnt'])

c.execute('SELECT COUNT(*) as cnt FROM sync_queue')
print('Sync queue:', c.fetchone()['cnt'])

c.execute('SELECT sync_status, COUNT(*) as cnt FROM conversations GROUP BY sync_status')
for r in c.fetchall():
    print(f"  conv sync_status={r['sync_status']}: {r['cnt']}")

c.execute('SELECT sync_status, COUNT(*) as cnt FROM messages GROUP BY sync_status')
for r in c.fetchall():
    print(f"  msg sync_status={r['sync_status']}: {r['cnt']}")

# Show columns in conversations table
c.execute("PRAGMA table_info(conversations)")
cols = [r['name'] for r in c.fetchall()]
print(f"conversations columns: {cols}")

conn.close()
