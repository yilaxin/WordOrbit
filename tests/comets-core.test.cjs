const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/VocabDesk/Website/comets-core.js');
const sample={id:'comet-synthetic',date:'2026-10-22',time:'08:40',title:'合成生活记录',context:'在测试咖啡店里',english:'Could I have it with oat milk?',meaning:'能换成燕麦奶吗？',tag:'餐饮'};
test('complete private records and local calendar dates',()=>{assert.equal(C.clean(sample).english,sample.english);assert.ok(C.validDate('2024-02-29'));for(const date of ['2026-02-29','2026-13-01','2026-2-03','1899-01-01'])assert.equal(C.validDate(date),false);assert.equal(C.localDate(new Date(2026,9,22,0,1)),'2026-10-22');});
test('strict fields prevent malformed or oversized imports',()=>{for(const patch of [{id:'<script>'},{time:'25:00'},{title:''},{english:''},{context:'x'.repeat(2001)},{meaning:{x:1}}])assert.throws(()=>C.clean({...sample,...patch}));assert.equal(C.clean({...sample,title:'<img src=x onerror=alert(1)>'}).title,'<img src=x onerror=alert(1)>');});
test('independent backup rejects other modules and validates the entire batch',()=>{const backup={format:'wordorbit-comets',version:1,entries:[sample]};assert.equal(C.parseBackup(backup).length,1);for(const format of ['wordorbit-nebula','wordorbit-mywords',null])assert.throws(()=>C.parseBackup({...backup,format}));assert.throws(()=>C.parseBackup({...backup,entries:[sample,{...sample,id:'other',english:''}]}));assert.throws(()=>C.parseBackup({...backup,entries:[sample,sample]}));});
test('merge never overwrites existing IDs or duplicate content',()=>{const original=C.clean(sample),changed={...original,english:'Changed'},duplicate={...original,id:'new-id'},added={...original,id:'new-id-2',date:'2026-10-21'};assert.deepEqual(C.merge([original],[changed,duplicate,added,added]),[added]);assert.equal(original.english,sample.english);});

test('calendar shifts cross months, leap days and the supported date limits', () => {
  assert.equal(C.shiftDate('2024-03-01', -1), '2024-02-29');
  assert.equal(C.shiftDate('2025-01-03', -6), '2024-12-28');
  assert.equal(C.shiftDate('1900-01-03', -29), '1900-01-01');
  assert.equal(C.shiftDate('9999-12-31', 30), '9999-12-31');
});

test('busy skies fade, replace and visit every record before any repeat', () => {
  const ids = Array.from({ length: 60 }, (_, i) => String(i));
  const rotation = C.createFlightRotation(ids, '0');
  assert.equal(rotation.active.size, 8);
  assert.equal(C.flightOpacity(rotation.active.get('0')), 0);
  const seen = new Set(rotation.active.keys());
  let faded = false, arrived = false, repeats = 0;
  for (let step = 0; step < 5000; step++) {
    const before = new Set(rotation.active.keys());
    rotation.advance(.05, '1');
    assert.ok(rotation.active.size <= C.FLIGHT_LIMIT);
    for (const [id, comet] of rotation.active) {
      const opacity = C.flightOpacity(comet);
      if (comet.age > 18 && opacity > 0 && opacity < 1) faded = true;
      if (!before.has(id)) {
        arrived ||= comet.entering && opacity === 0;
        if (seen.has(id)) {
          assert.equal(seen.size, ids.length);
          repeats++;
        }
        seen.add(id);
      }
    }
  }
  assert.equal(seen.size, 60);
  assert.ok(faded && arrived && repeats);
  assert.equal(rotation.active.get('1').age, 2.25, 'Hover holds just this flight');
});

test('a lone comet returns after fading', () => {
  const rotation = C.createFlightRotation(['only']);
  rotation.advance(19);
  assert.equal(C.flightOpacity(rotation.active.get('only')), .6);
  rotation.advance(1.5);
  assert.deepEqual(rotation.active.get('only'), { age: 0, entering: true });
});
