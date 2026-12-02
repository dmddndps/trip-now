import db from "@/lib/db";

type Args = Record<string, unknown>;
export type PendingEdit = { edit_id:number; kind:string; target_id:number|null; before_json:string|null; changes_json:string; status:string; trip_snapshot:string; created_at:string };
const kinds=["add_itinerary_item","update_itinerary_item","delete_itinerary_item","update_trip_info"];
const timeRE=/^([01]\d|2[0-3]):[0-5]\d$/;
const categories=["이동","관광","맛집","쇼핑","휴식","숙박","야외"];
const tripRow=()=>db.prepare("SELECT * FROM trips WHERE trip_id=1").get() as Args|undefined;
const itemRow=(id:number)=>db.prepare("SELECT * FROM itinerary WHERE trip_id=1 AND itinerary_id=?").get(id) as Args|undefined;
function check(kind:string,args:Args,trip:Args){
  const changes:Args={};
  if(kind==='update_trip_info'){
    if(args.travelers!==undefined){if(!Number.isInteger(args.travelers)||Number(args.travelers)<1||Number(args.travelers)>50)throw Error('인원은 1~50명이어야 해요.');changes.travelers=args.travelers;}
    if(args.budget_unlimited===true) changes.budget=null;
    else if(args.budget!==undefined){if(!Number.isSafeInteger(args.budget)||Number(args.budget)<=0||Number(args.budget)>1000000000)throw Error('예산을 올바르게 입력해 주세요.');changes.budget=args.budget;}
    if(args.preferences!==undefined){if(typeof args.preferences!=='string'||!args.preferences.trim()||args.preferences.length>1500)throw Error('여행 취향을 1~1500자로 입력해 주세요.');changes.preferences=args.preferences.trim();}
  }else if(kind!=='delete_itinerary_item'){
    for(const field of ['date','start_time','place_name','place_category','is_outdoor'])if(args[field]!==undefined)changes[field]=args[field];
    if(kind==='add_itinerary_item' && (!changes.date||!changes.start_time||!changes.place_name))throw Error('추가할 날짜·시간·장소가 필요해요.');
    if(changes.date!==undefined){const d=String(changes.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||Number.isNaN(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d||d<String(trip.start_date)||d>String(trip.end_date))throw Error('여행 기간 안의 올바른 날짜를 선택해 주세요.');}
    if(changes.start_time!==undefined&&!timeRE.test(String(changes.start_time)))throw Error('시간은 HH:MM으로 입력해 주세요.');
    if(changes.place_name!==undefined){if(typeof changes.place_name!=='string'||!changes.place_name.trim()||changes.place_name.length>150||/모의|가상 장소/.test(changes.place_name))throw Error('구체적인 실제 장소명이 필요해요.');changes.place_name=changes.place_name.trim();}
    if(changes.place_category!==undefined&&!categories.includes(String(changes.place_category)))throw Error('장소 분류를 확인해 주세요.');
    if(changes.is_outdoor!==undefined){if(typeof changes.is_outdoor!=='boolean'&&changes.is_outdoor!==0&&changes.is_outdoor!==1)throw Error('실내·야외 구분을 확인해 주세요.');changes.is_outdoor=changes.is_outdoor?1:0;}
    if(kind==='add_itinerary_item'){changes.place_category??='관광';changes.is_outdoor??=0;}
  }
  if(kind!=='delete_itinerary_item'&&!Object.keys(changes).length)throw Error('바꿀 내용이 없어요.');
  return changes;
}
function protectedItem(item:Args|undefined){if(!item)throw Error('일정이 없어요.');if(item.visit_status!=='planned')throw Error('방문 완료·건너뛴 일정은 먼저 남은 일정으로 되돌려 주세요.');if(item.reservation_status&&item.reservation_status!=='none')throw Error('예약된 일정은 자동 수정·삭제하지 않아요.');}
export function listPendingEdits(){return db.prepare("SELECT * FROM pending_edits WHERE trip_id=1 AND status='pending' ORDER BY edit_id").all() as PendingEdit[];}
export function proposeEdit(kind:string,args:Args){
  try{
    if(!kinds.includes(kind))throw Error('지원하지 않는 변경이에요.');
    const trip=tripRow();if(!trip)throw Error('먼저 여행을 만들어 주세요.');
    let before:Args|undefined;let target:number|null=null;
    if(kind==='update_itinerary_item'||kind==='delete_itinerary_item'){
      target=Number(args.itinerary_id);if(!Number.isInteger(target)||target<1)throw Error('일정 번호를 확인해 주세요.');before=itemRow(target);protectedItem(before);
    }
    const changes=check(kind,args,trip);
    if(before&&kind==='update_itinerary_item'&&Object.entries(changes).every(([k,v])=>before![k]===v))throw Error('현재 일정과 같은 내용이에요.');
    const previous=listPendingEdits().find(e=>e.kind===kind&&e.target_id===target&&e.changes_json===JSON.stringify(changes)&&e.trip_snapshot===JSON.stringify(trip));
    if(previous)return {ok:true,edit_id:previous.edit_id,pending:true};
    const r=db.prepare("INSERT INTO pending_edits(trip_id,kind,target_id,before_json,changes_json,trip_snapshot) VALUES(1,?,?,?,?,?)").run(kind,target,before?JSON.stringify(before):null,JSON.stringify(changes),JSON.stringify(trip));
    return {ok:true,edit_id:Number(r.lastInsertRowid),pending:true,note:'검토 카드에서 수락하기 전에는 일정이 바뀌지 않아요.'};
  }catch(e){return {ok:false,error:e instanceof Error?e.message:'변경 제안을 만들지 못했어요.'};}
}
export function resolveEdit(id:number,action:string){
  if(!Number.isInteger(id)||id<1||!['accept','reject'].includes(action))return {ok:false,error:'변경 정보를 확인해 주세요.'};
  return db.transaction(()=>{
    const e=db.prepare("SELECT * FROM pending_edits WHERE trip_id=1 AND edit_id=?").get(id) as PendingEdit|undefined;
    if(!e||e.status!=='pending')return {ok:false,error:'이미 처리했거나 만료된 제안이에요.'};
    if(action==='reject'){db.prepare("UPDATE pending_edits SET status='rejected' WHERE edit_id=?").run(id);return {ok:true};}
    try{
      const trip=tripRow();if(!trip||JSON.stringify(trip)!==e.trip_snapshot)throw Error('여행 정보가 바뀌었어요. 다시 제안받아 주세요.');
      const changes=check(e.kind,JSON.parse(e.changes_json),trip);
      let current:Args|undefined;
      if(e.target_id!==null){current=itemRow(e.target_id);protectedItem(current);if(JSON.stringify(current)!==e.before_json)throw Error('이후 수정된 일정이라 적용하지 않았어요. 다시 제안받아 주세요.');}
      if(e.kind==='add_itinerary_item'||e.kind==='update_itinerary_item'){
        const date=changes.date??current?.date;const time=changes.start_time??current?.start_time;
        if(db.prepare('SELECT 1 FROM itinerary WHERE trip_id=1 AND date=? AND start_time=? AND itinerary_id!=?').get(date,time,e.target_id??-1))throw Error('같은 시각에 다른 일정이 있어요. 시간을 조정해 다시 요청해 주세요.');
      }
      let affectedId: number | null = e.target_id;
      if(e.kind==='add_itinerary_item'){
        const inserted=db.prepare('INSERT INTO itinerary(trip_id,date,start_time,place_name,place_category,is_outdoor) VALUES(1,?,?,?,?,?)').run(changes.date,changes.start_time,changes.place_name,changes.place_category,changes.is_outdoor);
        affectedId=Number(inserted.lastInsertRowid);
      }
      else if(e.kind==='update_trip_info'){
        const keys=Object.keys(changes);db.prepare(`UPDATE trips SET ${keys.map(k=>k+'=?').join(',')} WHERE trip_id=1`).run(...keys.map(k=>changes[k]));
      }else if(e.kind==='delete_itinerary_item'){
        db.prepare("UPDATE proposals SET status='cancelled' WHERE trip_id=1 AND itinerary_id=? AND status='pending'").run(e.target_id);
        db.prepare('DELETE FROM itinerary WHERE trip_id=1 AND itinerary_id=?').run(e.target_id);
        affectedId=null;
      }else{
        const keys=Object.keys(changes);db.prepare(`UPDATE itinerary SET ${keys.map(k=>k+'=?').join(',')},source_seconds=NULL,source_evidence=NULL,time_origin='manual',schedule_status='normal' WHERE trip_id=1 AND itinerary_id=?`).run(...keys.map(k=>changes[k]),e.target_id);
        db.prepare("UPDATE proposals SET status='superseded' WHERE trip_id=1 AND itinerary_id=? AND status IN ('accepted','pending')").run(e.target_id);
      }
      db.prepare("UPDATE pending_edits SET status='accepted' WHERE edit_id=?").run(id);return {ok:true,affected_id:affectedId};
    }catch(err){db.prepare("UPDATE pending_edits SET status='stale' WHERE edit_id=?").run(id);return {ok:false,error:err instanceof Error?err.message:'적용하지 못했어요.'};}
  })();
}
