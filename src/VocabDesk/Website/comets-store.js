/* Isolated, lazy IndexedDB. All multi-record imports commit atomically. */
(()=>{
  let opened,chain=Promise.resolve();
  function db(){if(!opened)opened=new Promise((resolve,reject)=>{const r=indexedDB.open('wordorbit-comets-private-v1',1);r.onupgradeneeded=()=>{const entries=r.result.createObjectStore('entries',{keyPath:'id'});entries.createIndex('date','date');};r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();opened=null;};resolve(r.result);};r.onerror=()=>{opened=null;reject(r.error);};r.onblocked=()=>{opened=null;reject(Error('请关闭其他词轨窗口后重试'));};});return opened;}
  async function read(date){await chain.catch(()=>{});const database=await db();return new Promise((resolve,reject)=>{const store=database.transaction('entries').objectStore('entries'),r=date?store.index('date').getAll(date):store.getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
  function commit({puts=[],removes=[]}){const snapshot=structuredClone({puts,removes}),job=chain.catch(()=>{}).then(async()=>{const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('entries','readwrite'),store=tx.objectStore('entries');snapshot.puts.forEach(e=>store.put(e));snapshot.removes.forEach(id=>store.delete(id));tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('彗星保存失败'));tx.onerror=()=>reject(tx.error);});});chain=job;return job;}
  async function count(){await chain.catch(()=>{});const database=await db();return new Promise((resolve,reject)=>{const r=database.transaction('entries').objectStore('entries').count();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
  // Date-only key cursor: opening the calendar does not load private record bodies.
  async function dates(){await chain.catch(()=>{});const database=await db();return new Promise((resolve,reject)=>{const result=[],r=database.transaction('entries').objectStore('entries').index('date').openKeyCursor(null,'nextunique');r.onsuccess=()=>{const cursor=r.result;if(cursor){result.push(cursor.key);cursor.continue();}else resolve(result);};r.onerror=()=>reject(r.error);});}
  async function page(date,offset=0,limit=12){await chain.catch(()=>{});const database=await db();return new Promise((resolve,reject)=>{const store=database.transaction('entries').objectStore('entries'),source=date?store.index('date'):store,range=date?IDBKeyRange.only(date):null,result=[];let skip=offset;const r=source.openCursor(range);r.onsuccess=()=>{const cursor=r.result;if(!cursor||result.length>=limit){resolve(result);return;}if(skip){const n=skip;skip=0;cursor.advance(n);return;}result.push(cursor.value);cursor.continue();};r.onerror=()=>reject(r.error);});}
  // Keep only the fields used by the range list and renderer. Read the full
  // entry by ID when the learner opens its recall card or editor.
  async function range(start, end) {
    await chain.catch(() => {});
    const database = await db();
    return new Promise((resolve, reject) => {
      const summaries = [];
      const index = database.transaction('entries').objectStore('entries').index('date');
      const request = index.openCursor(IDBKeyRange.bound(start, end));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(summaries);
          return;
        }
        const { id, date, time, tag, title, appearance } = cursor.value;
        summaries.push({ id, date, time, tag, title, appearance });
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async function get(id) {
    await chain.catch(() => {});
    const database = await db();
    return new Promise((resolve, reject) => {
      const request = database.transaction('entries').objectStore('entries').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  window.CometsStore = { page, range, get, all: () => read(), count, dates, commit, flush: () => chain };
})();
