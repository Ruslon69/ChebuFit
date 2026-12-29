const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path');
const root=process.env.CHEBUFIT_BUILD,load=p=>require(path.join(root,p));
const {createDevelopmentFoodCatalog}=load('infrastructure/food-catalog/DevelopmentFoodCatalog.js');
const {createFoodSearchController}=load('features/food-catalog/application/FoodSearchController.js');
const {catalogFoodIdentity,catalogFoodToSnapshot,parseCatalogFood,previewCatalogFood}=load('features/food-catalog/domain/catalogFood.js');
const {foodNutrientLine}=load('features/food-catalog/model/messages.js');
const {createKeyValueRecentFoodsRepository}=load('infrastructure/food-catalog/KeyValueRecentFoodsRepository.js');
const {createFoodAddOperation}=load('application/nutrition/addCatalogFood.js');
const {rewardFoodEntryAdded,createFoodEntryRewardRecovery}=load('application/rewards/foodEntryRewards.js');
const {rewardWaterGoalReached}=load('application/rewards/waterGoalRewards.js');
const {createKeyValueNutritionRepository}=load('infrastructure/nutrition/KeyValueNutritionRepository.js');
const {createKeyValueOrangeWalletRepository}=load('infrastructure/rewards/KeyValueOrangeWalletRepository.js');
const n=load('features/nutrition/index.js'),r=load('features/rewards/index.js');
const {parseAddFoodContext,parseQuantityDraft}=load('features/nutrition/model/diaryPresentation.js');
const ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r.value},day='2026-10-18',stamp='2026-10-18T14:00:00+02:00',context={localDay:day,occurredAt:stamp};
const provider=createDevelopmentFoodCatalog(),find=async q=>ok(await provider.searchFoods({text:q})).foods;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function clock(){let id=0;const tasks=new Map();return{set(fn,ms){assert.equal(ms,300);tasks.set(++id,fn);return id},clear(id){tasks.delete(id)},run(){const pending=[...tasks.values()];tasks.clear();pending.forEach(fn=>fn())},get size(){return tasks.size}}}
let fixtures=0;
function fixture(){
 const data=new Map(),identity='food-add-'+(++fixtures);let id=0,fail=null;
 const storage={async getItem(k){return data.get(k)??null},async setItem(k,v){if(fail&&k.includes(fail))throw Error('disk');data.set(k,v)}};
 const nutrition=()=>n.createNutritionService({...createKeyValueNutritionRepository(storage,'real'),identity},{now:()=>stamp,nextId:()=>`${identity}-${++id}`});
 const wallet=()=>r.createOrangeWalletService({...createKeyValueOrangeWalletRepository(storage,'developmentDemo'),identity:identity+'-wallet'},{now:()=>stamp});
 const recents=()=>createKeyValueRecentFoodsRepository(storage,'developmentDemo');
 const operation=()=>createFoodAddOperation({nutrition:nutrition(),wallet:wallet(),recents:recents()});
 const add=async(input={})=>operation().submit({food:(await find('бан'))[0],localDate:day,meal:'breakfast',quantityGrams:170,rewardContext:context,...input});
 return{data,storage,nutrition,wallet,recents,operation,add,fail:value=>{fail=value}};
}
test('A/Q: route carries explicit historical date/meal; changing meal does not replace product or date',()=>{
 assert.deepEqual(parseAddFoodContext({date:'2026-10-17',meal:'dinner'},day),{date:'2026-10-17',meal:'dinner'});
 assert.equal(parseAddFoodContext({date:'2026-10-19',meal:'dinner'},day),null);
});
test('D/E/J/K: deterministic 26-food catalog supports Russian/brand partial, case-insensitive multiword matching',async()=>{
 assert.equal((await find('рис')).length,2);assert.equal((await find('TILDA'))[0].source.foodId,'tilda');
 assert.deepEqual(await find('тунец'),await find('ТУНЕЦ'));assert.equal((await find('john'))[0].brand,'John West');
 assert.equal((await find('tilda рис'))[0].source.foodId,'tilda');assert.equal((await find('бан'))[0].name,'Банан');
 assert.equal((await find('zzzz-no-food')).length,0);
 const food=(await find('tilda'))[0];assert.equal(foodNutrientLine(food.nutrients,'ru'),'150 ккал · Б 3,2 · Ж 1,1 · У 31,4');
 assert.equal(catalogFoodIdentity(food),'["chebufit-development","tilda"]');
 assert.equal(typeof provider.getByBarcode,'undefined');
});
test('B/C: empty and whitespace queries remain initial and never invoke search; suggestions are not history',async()=>{
 const scheduler=clock();let calls=0;
 const c=createFoodSearchController({...provider,async searchFoods(){calls++;return{ok:true,value:{foods:[]}}}},{scheduler});
 await c.start();assert.equal(c.getSnapshot().status,'initial');assert.equal(c.getSnapshot().foods.length,6);
 c.setQuery('   ');scheduler.run();await flush();assert.equal(c.getSnapshot().status,'initial');assert.equal(calls,0);c.dispose();
});
test('F: debounce coalesces rapid queries, trims input, and never lets old results replace newer results',async()=>{
 const scheduler=clock(),pending=new Map(),queries=[];
 const c=createFoodSearchController({...provider,searchFoods(q){queries.push(q.text);return new Promise(resolve=>pending.set(q.text,resolve))}},{scheduler});
 await c.start();c.setQuery('б');c.setQuery(' ба ');assert.equal(scheduler.size,1);assert.equal(queries.length,0);scheduler.run();
 c.setQuery(' tilda ');scheduler.run();assert.deepEqual(queries,['ба','tilda']);
 pending.get('tilda')({ok:true,value:{foods:await find('tilda')}});await flush();assert.equal(c.getSnapshot().foods[0].source.foodId,'tilda');
 pending.get('ба')({ok:true,value:{foods:await find('бан')}});await flush();assert.equal(c.getSnapshot().query,'tilda');c.dispose();
});
test('F: clearing/disposal cancels in-flight generation, including failures and slow suggestions',async()=>{
 const scheduler=clock();let resolveSearch,resolveSuggestions;
 const c=createFoodSearchController({searchFoods(){return new Promise(resolve=>{resolveSearch=resolve})},getSuggestions(){return new Promise(resolve=>{resolveSuggestions=resolve})}},{scheduler});
 void c.start();c.setQuery('бан');scheduler.run();c.setQuery('');resolveSearch({ok:false,error:'providerUnavailable'});await flush();assert.equal(c.getSnapshot().status,'initial');
 c.dispose();resolveSuggestions({ok:true,value:await find('бан')});await flush();assert.equal(c.getSnapshot().foods.length,0);
});
test('G/H/I: no results, provider failure, thrown failure and retry have deliberate async states',async()=>{
 const scheduler=clock();let attempt=0;
 const c=createFoodSearchController({...provider,async searchFoods(){attempt++;if(attempt===1)return{ok:false,error:'providerUnavailable'};if(attempt===2)throw Error('network');return{ok:true,value:{foods:[]}}}},{scheduler});
 await c.start();c.setQuery('missing');assert.equal(c.getSnapshot().status,'searching');scheduler.run();await flush();assert.equal(c.getSnapshot().status,'error');
 await c.retry();assert.equal(c.getSnapshot().status,'error');await c.retry();assert.equal(c.getSnapshot().status,'empty');c.dispose();
});
test('malformed provider response fails instead of displaying plausible fake food',async()=>{
 const scheduler=clock(),c=createFoodSearchController({...provider,async searchFoods(){return{ok:true,value:{foods:[{name:'bad'}]}}}},{scheduler});
 c.setQuery('bad');scheduler.run();await flush();assert.equal(c.getSnapshot().status,'error');c.dispose();
});
test('L–P: 100g default basis, positive decimal quantity, exact existing domain rounding and overflow protections',async()=>{
 const food=(await find('tilda'))[0];assert.deepEqual(ok(previewCatalogFood(food,100)),food.nutrients);
 assert.equal(parseQuantityDraft('150,5'),150.5);for(const grams of[0,-1,Infinity])assert.equal(previewCatalogFood(food,grams).ok,false);
 assert.deepEqual(ok(previewCatalogFood(food,250)),{energyCentiKcal:37500,proteinMg:8000,fatMg:2750,carbsMg:78500});
 const quantity=ok(n.quantityFromGrams(33.333));assert.deepEqual(ok(previewCatalogFood(food,33.333)),ok(n.entryNutrition({food:ok(catalogFoodToSnapshot(food)),quantity})));
});
test('S: snapshot conversion detaches provider nutrition and preserves source/brand/barcode',async()=>{
 const food={...(await find('tilda'))[0],barcode:'1234567890123'};const snapshot=ok(catalogFoodToSnapshot(food));
 assert.deepEqual(snapshot.source,{provider:'chebufit-development',externalId:'tilda',barcode:'1234567890123'});assert.equal(snapshot.brand,'Tilda');
 food.nutrients.energyCentiKcal=1;assert.equal(snapshot.nutrients.energyCentiKcal,15000);
 assert.equal(parseCatalogFood({...food,nutrients:{...food.nutrients,fatMg:-1}}).ok,false);
});
test('R–X/AB/AF/AG/AH: real Add persists correct snapshot/date/meal/quantity/totals and one +17 celebration from demo 248',async()=>{
 const f=fixture();assert.equal(ok(await f.wallet().loadWallet()).balance,248);
 const added=ok(await f.add());assert.equal(added.change.entry.localDate,day);assert.equal(added.change.entry.meal,'breakfast');assert.equal(added.change.entry.quantity.milliGrams,170000);
 assert.equal(added.change.view.summary.totals.energyCentiKcal,15130);
 assert.deepEqual(added.notice,{id:`food:${added.change.entry.id}`,amount:17,includesWelcome:true,kind:'celebration'});
 const wallet=ok(await f.wallet().loadWallet());assert.equal(wallet.balance,265);assert.deepEqual(wallet.state.ledger.map(e=>e.grant.eventType),['mealLogged','activeDayQualified','welcomeReward']);
 assert.equal(wallet.state.ledger.some(e=>e.grant.eventType==='plannedMealsCompleted'),false);
 assert.deepEqual(ok(await f.nutrition().getDay(day)),added.change.view);
});
test('Y: repeated/concurrent submission of one selection commits one entry, one recent, one reward batch',async()=>{
 const f=fixture(),operation=f.operation(),input={food:(await find('бан'))[0],localDate:day,meal:'breakfast',quantityGrams:170,rewardContext:context};
 const results=await Promise.all(Array.from({length:20},()=>operation.submit(input)));results.forEach(ok);
 assert.equal(new Set(results.map(r=>r.value.change.entry.id)).size,1);assert.equal(ok(await f.nutrition().getDay(day)).diary.entries.length,1);
 assert.equal(ok(await f.wallet().loadWallet()).state.ledger.length,3);assert.equal(ok(await f.recents().load()).length,1);
 assert.deepEqual(await operation.submit(input),results[0]);
});
test('Z/AA: seed, search, select/preview, cancel, read and relaunch never grant or fabricate recents',async()=>{
 const f=fixture(),wallet=ok(await f.wallet().loadWallet());
 const demo=n.createNutritionService({...createKeyValueNutritionRepository(f.storage,'developmentDemo'),identity:'seed-'+fixtures},{now:()=>stamp,nextId:()=> 'not-used'});
 ok(await demo.getDay(day));ok(await demo.getDay(day));const food=(await find('бан'))[0];ok(previewCatalogFood(food,170));
 assert.deepEqual(ok(await f.wallet().loadWallet()),wallet);assert.deepEqual(ok(await f.recents().load()),[]);
});
test('AC/AD/AI: delete/re-add, edit/move and persisted replay cannot farm rewards or reverse grants',async()=>{
 const f=fixture(),first=ok(await f.add()),earned=ok(await f.wallet().loadWallet());
 ok(await f.nutrition().updateEntryDetails(day,first.change.entry.id,{meal:'lunch',quantityGrams:150}));ok(await f.nutrition().deleteEntry(day,first.change.entry.id));
 assert.deepEqual(ok(await f.wallet().loadWallet()),earned);
 const second=ok(await f.add());assert.equal(second.notice,null);assert.equal(ok(await f.wallet().loadWallet()).balance,265);
 const replay=await rewardFoodEntryAdded(f.wallet(),first.change.fact,context);assert.equal(ok(replay).amount,0);assert.equal(r.createOrangeRewardNotice(replay,'replay'),null);
});
test('AE: next local action day grants +7 again, never another welcome',async()=>{
 const f=fixture();ok(await f.add());const tomorrow={localDay:'2026-10-19',occurredAt:'2026-10-19T12:00:00+02:00'};
 const added=ok(await f.add({localDate:'2026-10-19',rewardContext:tomorrow}));assert.equal(added.notice.amount,7);assert.equal(added.notice.kind,'micro');assert.equal(ok(await f.wallet().loadWallet()).balance,272);
});
test('AJ/AK: Water welcome/active day are respected; first Food adds only +2 and feedback is micro',async()=>{
 const f=fixture();assert.equal(ok(await rewardWaterGoalReached(f.wallet(),context)).amount,17);
 const added=ok(await f.add());assert.equal(added.notice.amount,2);assert.equal(added.notice.kind,'micro');assert.equal(added.notice.includesWelcome,false);
 assert.equal(ok(await rewardWaterGoalReached(f.wallet(),context)).amount,0);assert.equal(ok(await f.wallet().loadWallet()).balance,267);
});
test('historical meal/date persist exactly; action day is current and cannot be farmed by cycling diary dates',async()=>{
 const f=fixture();const first=ok(await f.add({localDate:'2026-10-15',meal:'dinner'}));
 assert.equal(first.change.entry.localDate,'2026-10-15');assert.equal(first.change.entry.meal,'dinner');assert.equal(first.notice.amount,17);
 const second=ok(await f.add({localDate:'2026-10-16',meal:'lunch'}));assert.equal(second.notice,null);
 const grants=ok(await f.wallet().loadWallet()).state.ledger;assert.ok(grants.every(e=>e.grant.localDay===day));
 assert.equal(ok(await f.nutrition().getDay(day)).diary.entries.length,0);
});
test('failed diary save grants nothing and records no recent; retry is safe',async()=>{
 const f=fixture(),operation=f.operation(),input={food:(await find('бан'))[0],localDate:day,meal:'breakfast',quantityGrams:170,rewardContext:context};
 f.fail('nutrition');assert.equal((await operation.submit(input)).ok,false);assert.equal(ok(await f.wallet().loadWallet()).balance,248);assert.deepEqual(ok(await f.recents().load()),[]);
 f.fail(null);assert.equal(ok(await operation.submit(input)).notice.amount,17);
});
test('wallet failure leaves committed food intact, no fake feedback, and same operation cannot add twice',async()=>{
 const f=fixture(),operation=f.operation(),input={food:(await find('бан'))[0],localDate:day,meal:'breakfast',quantityGrams:170,rewardContext:context};
 f.fail('orange-wallet');
 const first=ok(await operation.submit(input));
 assert.equal(first.change.view.diary.entries.length,1);
 assert.equal(first.rewardFailed,true);assert.equal(first.notice,null);assert.equal(ok(await f.recents().load()).length,1);
 assert.deepEqual(ok(await operation.submit(input)),first);assert.equal(ok(await f.nutrition().getDay(day)).diary.entries.length,1);
});

test('recovery delivers a saved historical addition on its original action day without adding food again', async () => {
  const f = fixture();
  f.fail('orange-wallet');
  const first = ok(await f.add({ localDate: '2026-10-15', meal: 'dinner' }));
  const saved = ok(await f.nutrition().getDay('2026-10-15'));
  const [pending] = ok(await f.nutrition().listPendingAdditions());
  assert.deepEqual(pending, { fact: first.change.fact, action: context });
  f.fail(null);
  const notices = [];
  const recover = createFoodEntryRewardRecovery(f.nutrition(), f.wallet());
  assert.equal(await recover(notice => notices.push(notice)), true);
  assert.deepEqual(notices.map(notice => notice.amount), [17]);
  assert.deepEqual(ok(await f.nutrition().getDay('2026-10-15')), saved);
  assert.deepEqual(ok(await f.nutrition().listPendingAdditions()), []);
  assert.ok(ok(await f.wallet().loadWallet()).state.ledger.every(entry => entry.grant.localDay === day));
  assert.equal(await recover(notice => notices.push(notice)), true);
  assert.equal(notices.length, 1);
});

test('an unfinished acknowledgement after a successful live Add replays without changing the credited wallet', async () => {
  const f = fixture();
  const nutrition = { ...f.nutrition(), acknowledgeAddition: async () => ({ ok: false, error: 'storageUnavailable' }) };
  const operation = createFoodAddOperation({ nutrition, wallet: f.wallet(), recents: f.recents() });
  const added = ok(await operation.submit({ food: (await find('бан'))[0], localDate: day, meal: 'breakfast', quantityGrams: 100, rewardContext: context }));
  assert.equal(added.rewardFailed, false);
  assert.equal(added.notice.amount, 17);
  assert.equal(ok(await f.nutrition().listPendingAdditions()).length, 1);
  const before = f.data.get('@chebufit/orange-wallet/developmentDemo');
  const notices = [];
  const recover = createFoodEntryRewardRecovery(f.nutrition(), f.wallet());
  assert.equal(await recover(notice => notices.push(notice)), true);
  assert.equal(f.data.get('@chebufit/orange-wallet/developmentDemo'), before);
  assert.deepEqual(ok(await f.nutrition().listPendingAdditions()), []);
  assert.deepEqual(notices, []);
});

test('editing, moving and deleting a saved entry retain its original pending Add and reserve its ID', async () => {
  const f = fixture();
  f.fail('orange-wallet');
  const added = ok(await f.add());
  const nutrition = f.nutrition();
  const pending = ok(await nutrition.listPendingAdditions());
  ok(await nutrition.updateEntryDetails(day, added.change.entry.id, { meal: 'lunch', quantityGrams: 75 }));
  ok(await nutrition.deleteEntry(day, added.change.entry.id));
  assert.deepEqual(ok(await nutrition.listPendingAdditions()), pending);
  const collision = n.createNutritionService({
    ...createKeyValueNutritionRepository(f.storage, 'real'), identity: 'pending-id-' + fixtures,
  }, { now: () => stamp, nextId: () => added.change.entry.id });
  const repeated = await collision.addEntry({ localDate: day, meal: 'lunch', food: added.change.entry.food, quantityGrams: 100 }, context);
  assert.equal(repeated.error, 'duplicateEntryId');
  f.fail(null);
  assert.equal(await createFoodEntryRewardRecovery(nutrition, f.wallet())(() => {}), true);
  assert.deepEqual(ok(await nutrition.getDay(day)).diary.entries, []);
  assert.equal(ok(await f.wallet().loadWallet()).balance, 265);
});

test('several pending additions retain each action day and obey daily caps across concurrent recovery calls', async () => {
  const f = fixture();
  f.fail('orange-wallet');
  ok(await f.add({ localDate: '2026-10-15' }));
  ok(await f.add({ localDate: '2026-10-15' }));
  ok(await f.add({ localDate: '2026-10-15', rewardContext: { localDay: '2026-10-19', occurredAt: '2026-10-19T12:00:00Z' } }));
  const diary = ok(await f.nutrition().getDay('2026-10-15'));
  f.fail(null);
  const notices = [], recover = createFoodEntryRewardRecovery(f.nutrition(), f.wallet());
  const outcomes = await Promise.all(Array.from({ length: 5 }, () => recover(notice => notices.push(notice))));
  assert.ok(outcomes.every(Boolean));
  assert.deepEqual(notices.map(notice => notice.amount), [17, 7]);
  assert.equal(ok(await f.wallet().loadWallet()).balance, 272);
  assert.deepEqual(ok(await f.nutrition().listPendingAdditions()), []);
  assert.deepEqual(ok(await f.nutrition().getDay('2026-10-15')), diary);
});

test('live Add racing with startup recovery produces one reward notice and one diary entry', async () => {
  const f = fixture(), notices = [];
  let releaseAdd, markSaved;
  const released = new Promise(resolve => { releaseAdd = resolve; });
  const saved = new Promise(resolve => { markSaved = resolve; });
  const source = f.nutrition();
  const operation = createFoodAddOperation({
    nutrition: {
      ...source,
      async addEntry(...args) {
        const result = await source.addEntry(...args);
        markSaved();
        await released;
        return result;
      },
    },
    wallet: f.wallet(), recents: f.recents(),
  });
  const pending = operation.submit({ food: (await find('бан'))[0], localDate: day, meal: 'breakfast', quantityGrams: 100, rewardContext: context });
  await saved;
  const recover = createFoodEntryRewardRecovery(f.nutrition(), f.wallet());
  assert.equal(await recover(notice => notices.push(notice)), true);
  releaseAdd();
  const result = ok(await pending);
  if (result.notice) notices.push(result.notice);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].amount, 17);
  assert.equal(ok(await f.wallet().loadWallet()).balance, 265);
  assert.equal(ok(await f.nutrition().getDay(day)).diary.entries.length, 1);
  assert.deepEqual(ok(await f.nutrition().listPendingAdditions()), []);
});

test('a tentative cached diary write must be confirmed before recovery can grant a reward', async () => {
  const f = fixture(), repository = createKeyValueNutritionRepository(f.storage, 'real');
  let rejectSave = true;
  const nutrition = n.createNutritionService({
    ...repository, identity: 'cached-food-source-' + fixtures,
    async save(state) {
      if (!rejectSave) return repository.save(state);
      f.data.set('@chebufit/nutrition/real', JSON.stringify(state));
      return { ok: false, error: 'storageUnavailable' };
    },
  }, { now: () => stamp, nextId: () => 'cached-food-entry' });
  const operation = createFoodAddOperation({ nutrition, wallet: f.wallet(), recents: f.recents() });
  const added = await operation.submit({ food: (await find('бан'))[0], localDate: day, meal: 'breakfast', quantityGrams: 100, rewardContext: context });
  assert.equal(added.ok, false);
  const notices = [], recover = createFoodEntryRewardRecovery(nutrition, f.wallet());
  assert.equal(await recover(notice => notices.push(notice)), false);
  assert.equal(ok(await f.wallet().loadWallet()).balance, 248);
  assert.deepEqual(notices, []);
  rejectSave = false;
  assert.equal(await recover(notice => notices.push(notice)), true);
  assert.equal(ok(await f.wallet().loadWallet()).balance, 265);
  assert.equal(ok(await nutrition.getDay(day)).diary.entries.length, 1);
});

test('a cached wallet credit after a rejected native write cannot clear a pending food addition', async () => {
  const f = fixture(), cache = new Map();
  let rejectWalletWrites = true;
  const wallet = r.createOrangeWalletService({
    ...createKeyValueOrangeWalletRepository({
      async getItem(key) { return cache.get(key) ?? f.storage.getItem(key); },
      async setItem(key, value) {
        cache.set(key, value);
        if (rejectWalletWrites) throw Error('Native wallet write failed');
        await f.storage.setItem(key, value);
      },
    }, 'developmentDemo'), identity: 'cached-food-wallet-' + fixtures,
  }, { now: () => stamp });
  const nutrition = f.nutrition();
  const operation = createFoodAddOperation({ nutrition, wallet, recents: f.recents() });
  const result = ok(await operation.submit({ food: (await find('бан'))[0], localDate: day, meal: 'breakfast', quantityGrams: 100, rewardContext: context }));
  assert.equal(result.rewardFailed, true);
  const notices = [], recover = createFoodEntryRewardRecovery(nutrition, wallet);
  assert.equal(await recover(notice => notices.push(notice)), false);
  assert.equal(ok(await nutrition.listPendingAdditions()).length, 1);
  assert.equal(ok(await f.wallet().loadWallet()).balance, 248);
  rejectWalletWrites = false;
  assert.equal(await recover(notice => notices.push(notice)), true);
  assert.deepEqual(notices, []);
  assert.deepEqual(ok(await nutrition.listPendingAdditions()), []);
  cache.clear();
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
});
test('recent failure never undoes committed diary/rewards or asks user to repeat Add',async()=>{
 const f=fixture();f.fail('recent-foods');const added=ok(await f.add());assert.equal(added.recentSaved,false);assert.equal(added.notice.amount,17);assert.equal(added.change.view.diary.entries.length,1);
});
test('recents are persistent, newest-first, deduplicated by provider identity and bounded to 30',async()=>{
 const f=fixture(),banana=(await find('бан'))[0],tilda=(await find('tilda'))[0];
 ok(await f.add());ok(await f.add({food:tilda}));ok(await f.add());const recent=ok(await f.recents().load());
 assert.deepEqual(recent.map(r=>r.food.source.foodId),['banana','tilda']);
 for(let i=0;i<35;i++)ok(await f.recents().record({...banana,source:{...banana.source,foodId:'food-'+i}},stamp));
 const capped=ok(await f.recents().load());assert.equal(capped.length,30);assert.equal(capped[0].food.source.foodId,'food-34');
});
test('recent corrupt/unsupported data fails safely, preserves raw state, and demo/real stores stay isolated',async()=>{
 const f=fixture(),key='@chebufit/recent-foods/developmentDemo',food=(await find('бан'))[0];
 for(const raw of ['bad','null','{"schemaVersion":2}','{"schemaVersion":1,"foods":[{}]}']){
 f.data.set(key,raw);assert.equal((await f.recents().load()).ok,false);assert.equal((await f.recents().record(food,stamp)).ok,false);assert.equal(f.data.get(key),raw);
 }
 assert.deepEqual(ok(await createKeyValueRecentFoodsRepository(f.storage,'real').load()),[]);
});
test('provider duplicate identities collapse into one stable result; subscriber errors cannot corrupt search state',async()=>{
 const food=(await find('tilda'))[0],scheduler=clock();
 const c=createFoodSearchController({...provider,async searchFoods(){return{ok:true,value:{foods:[food,food]}}}},{scheduler});
 c.subscribe(()=>{throw Error('consumer')});c.setQuery('tilda');scheduler.run();await flush();
 assert.equal(c.getSnapshot().status,'results');assert.equal(c.getSnapshot().foods.length,1);c.dispose();
});
test('catalog normalization rejects invalid identity, barcode, image URL, serving, and fractional canonical nutrients',async()=>{
 const food=(await find('tilda'))[0];
 for(const changes of [{source:{providerId:'',foodId:'a'}},{barcode:''},{barcode:2},{imageUrl:'file:///private/file'},{serving:{label:'piece',grams:0}},{nutrients:{...food.nutrients,proteinMg:1.5}}])assert.equal(parseCatalogFood({...food,...changes}).ok,false);
});

test('last selected meal earns one orange independently of size, daily cap survives re-add and changes', async () => {
  const f = fixture();
  ok(await f.nutrition().setPlannedMeals(['breakfast','dinner']));
  const first = ok(await f.add());
  assert.equal(first.notice.amount, 17);
  assert.deepEqual(first.change.view.plan.missing, ['dinner']);
  assert.equal(ok(await f.add({meal:'snacks'})).notice, null);
  const last = ok(await f.add({meal:'dinner', quantityGrams:0.1}));
  assert.equal(last.notice.amount, 1);
  assert.equal(last.change.fact.completedPlan, true);
  ok(await f.nutrition().deleteEntry(day, last.change.entry.id));
  assert.equal(ok(await f.add({meal:'dinner'})).notice, null);
  ok(await f.nutrition().setPlannedMeals(['lunch']));
  assert.equal(ok(await f.add({meal:'lunch'})).notice, null);
  const grants = ok(await f.wallet().loadWallet()).state.ledger.filter(e => e.grant.eventType === 'plannedMealsCompleted');
  assert.equal(grants.length, 1);
  assert.deepEqual(ok(await f.nutrition().listPendingAdditions()), []);
});

test('single planned meal combines with welcome, historical logging and corrections cannot earn plan bonus', async () => {
  const f = fixture();
  ok(await f.nutrition().setPlannedMeals(['breakfast']));
  const first = ok(await f.add());
  assert.equal(first.notice.amount, 18);
  const g = fixture();
  ok(await g.nutrition().setPlannedMeals(['lunch']));
  const past = ok(await g.add({localDate:'2026-10-17',meal:'lunch'}));
  assert.equal(past.change.fact.completedPlan, undefined);
  assert.equal(past.notice.amount, 17);
  const added = ok(await g.add());
  ok(await g.nutrition().moveEntry(day, added.change.entry.id, 'lunch'));
  assert.deepEqual(ok(await g.nutrition().listPendingAdditions()), []);
  assert.equal(ok(await g.wallet().loadWallet()).state.ledger.some(e=>e.grant.eventType==='plannedMealsCompleted'),false);
});

test('interrupted plan reward survives settings changes and deletion, no duplicate on replay', async () => {
  const f = fixture();
  ok(await f.nutrition().setPlannedMeals(['dinner']));
  f.fail('orange-wallet');
  const added = ok(await f.add({ meal:'dinner' }));
  assert.equal(added.rewardFailed, true);
  f.fail(null);
  ok(await f.nutrition().setPlannedMeals([]));
  ok(await f.nutrition().deleteEntry(day, added.change.entry.id));
  const [pending] = ok(await f.nutrition().listPendingAdditions());
  assert.equal(pending.fact.completedPlan, true);
  const recover = createFoodEntryRewardRecovery(f.nutrition(),f.wallet()), amounts = [];
  await Promise.all([recover(n=>amounts.push(n.amount)),recover(n=>amounts.push(n.amount))]);
  assert.deepEqual(amounts,[18]);
  assert.deepEqual(ok(await f.nutrition().listPendingAdditions()), []);
});

test('search distinguishes an unavailable provider from rate limits and connection issues', () => {
  const { getFoodCatalogMessages, searchFailureTitle } = load('features/food-catalog/model/messages.js');
  for (const locale of ['ru', 'en']) {
    const copy = getFoodCatalogMessages(locale);
    assert.equal(searchFailureTitle(copy, 'server'), copy.serverError);
    assert.equal(searchFailureTitle(copy, 'rateLimited'), copy.rateLimited);
    assert.equal(searchFailureTitle(copy, 'network'), copy.error);
    assert.notEqual(copy.serverError, copy.error);
    assert.ok(copy.offlineHint && copy.manual);
  }
});
