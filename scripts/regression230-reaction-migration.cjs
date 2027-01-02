'use strict';
const assert=require('node:assert/strict'),DB=require('better-sqlite3');
const {ensureMessaging}=require('../src/groups230-messaging');
const {catalog}=require('../src/reactions-catalog188');
const db=new DB(':memory:');
db.exec(`CREATE TABLE groups230(id TEXT PRIMARY KEY);
 CREATE TABLE group_members230(id TEXT PRIMARY KEY);`);
ensureMessaging(db);
db.exec(`INSERT INTO groups230 VALUES('group');INSERT INTO group_members230 VALUES('member');
 INSERT INTO group_epochs230 VALUES('group',1,'member',1);
 DROP TABLE group_reactions230;
 CREATE TABLE group_reactions230(message_id INTEGER NOT NULL REFERENCES group_messages230(id),member_id TEXT NOT NULL REFERENCES group_members230(id),emoji TEXT NOT NULL,PRIMARY KEY(message_id,member_id));`);
const legacy=['😂','❤️','👍','👎','🔥','🥰','👏','😮','😢','🎉','🤔','😍','😡','😁','🙏','💯'];
for(let i=0;i<legacy.length;i++){
 db.prepare("INSERT INTO group_messages230(id,group_id,client_id,sender,epoch,kind,sealed,anonymous,created,change_seq) VALUES(?,'group',?,'member',1,'text','ciphertext',0,1,?)").run(i+1,String(i),i+1);
 db.prepare('INSERT INTO group_reactions230 VALUES(?,?,?)').run(i+1,'member',legacy[i]);
}
ensureMessaging(db);ensureMessaging(db);
const rows=db.prepare('SELECT * FROM group_reactions230 ORDER BY id').all();
assert.equal(rows.length,legacy.length);
assert.deepEqual(rows.map(r=>catalog.byId.get(r.reaction_id).value),legacy);
assert(rows.every(r=>r.created_at===null));
assert.equal(catalog.reactions.length,69);
db.close();console.log('PASS 230.0.19 all 16 legacy reactions retained across repeat migration, no fabricated timestamps');
