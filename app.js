(() => {
  const cfg = window.MAZRAATY_CONFIG || {};
  const configured = cfg.SUPABASE_URL?.includes("supabase.co") && !cfg.SUPABASE_URL.includes("YOUR-") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const $ = id => document.getElementById(id);
  const today = new Date().toISOString().slice(0,10);
  ["flockDate","dailyDate","feedDate","healthDate","financeDate"].forEach(id=>{ if($(id)) $(id).value=today; });
  $("year").textContent = new Date().getFullYear();

  let supa=null, authMode="login", profile=null, farms=[], barns=[], flocks=[];
  const tables = {farms:"farms",barns:"barns",flocks:"flocks",daily:"daily_records",feed:"feed_transactions",health:"health_records",finance:"financial_transactions"};
  const titles={dashboard:"لوحة التحكم",farms:"المزارع والعنابر",flocks:"الدورات والقطعان",daily:"السجل اليومي",feed:"العلف والمخزون",health:"التحصينات والعلاج",finance:"المصروفات والمبيعات",admin:"إدارة العملاء"};
  function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),3000)}
  function msg(el,text,isError=true){el.textContent=text;el.style.color=isError?"#b74343":"#277b55"}
  function showAuth(){ $("authView").classList.remove("hidden");$("appView").classList.add("hidden");}
  function showApp(){ $("authView").classList.add("hidden");$("appView").classList.remove("hidden");}
  function setPage(name){document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));$(name+"Page").classList.remove("hidden");document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===name));$("pageTitle").textContent=titles[name]||"مزرعتي";$("sidebar").classList.remove("open");}
  document.querySelectorAll("[data-auth-tab]").forEach(b=>b.addEventListener("click",()=>{authMode=b.dataset.authTab;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("nameWrap").classList.toggle("hidden",authMode!=="signup");$("authSubmit").textContent=authMode==="login"?"دخول":"إنشاء الحساب";$("password").autocomplete=authMode==="login"?"current-password":"new-password";}));
  document.querySelectorAll(".nav-btn").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.page)));
  document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.go)));
  $("menuBtn").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
  $("logoutBtn").addEventListener("click",async()=>{await supa.auth.signOut();});

  async function init(){
    if(!configured){showAuth();msg($("authMessage"),"يلزم إعداد رابط Supabase والمفتاح العام في ملف config.js أولاً.");$("authSubmit").disabled=true;return;}
    if(!window.supabase){msg($("authMessage"),"تعذر تحميل مكتبة الاتصال. تحقق من الإنترنت.");return;}
    supa=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
    const {data:{session}}=await supa.auth.getSession();
    if(session) await enterApp(session.user); else showAuth();
    supa.auth.onAuthStateChange((_event,session)=>{if(session) enterApp(session.user);else showAuth()});
  }
  $("authForm").addEventListener("submit",async e=>{
    e.preventDefault();if(!supa)return;
    const email=$("email").value.trim(),password=$("password").value;
    $("authSubmit").disabled=true;msg($("authMessage"),"جارٍ التنفيذ...",false);
    try{
      if(authMode==="signup"){
        const {data,error}=await supa.auth.signUp({email,password,options:{data:{full_name:$("fullName").value.trim()}}});
        if(error)throw error;
        msg($("authMessage"),data.session?"تم إنشاء الحساب.":"تم إنشاء الحساب. راجع بريدك لتأكيده إذا كان التأكيد مفعلاً.",false);
      }else{
        const {error}=await supa.auth.signInWithPassword({email,password});if(error)throw error;
      }
    }catch(err){msg($("authMessage"),err.message||"حدث خطأ");}
    finally{$("authSubmit").disabled=false;}
  });
  async function enterApp(user){
    showApp();$("userLabel").textContent=user.email||"مستخدم";$("farmContext").textContent="حسابك: "+(user.email||"");
    try{
      const {data,error}=await supa.from("profiles").select("full_name,role").eq("id",user.id).single();if(error)throw error;
      profile=data;
      if(data.role==="platform_admin")document.querySelectorAll(".admin-only").forEach(x=>x.classList.remove("hidden"));
      await refreshAll();
    }catch(err){toast("تعذر تحميل الملف الشخصي. تأكد من تنفيذ schema.sql: "+err.message);}
  }
  async function getRows(table,order="created_at"){const {data,error}=await supa.from(table).select("*").order(order,{ascending:false});if(error)throw error;return data||[]}
  async function refreshAll(){
    try{
      const [f,b,fl]=await Promise.all([getRows("farms"),getRows("barns"),getRows("flocks")]);farms=f;barns=b;flocks=fl;
      fillSelect("barnFarm",farms,"id","name");fillSelect("flockBarn",barns,"id","name");fillSelect("dailyFlock",flocks,"id","name");fillSelect("healthFlock",flocks,"id","name");fillSelect("feedFarm",farms,"id","name");fillSelect("financeFarm",farms,"id","name");
      renderFarms();renderFlocks();await Promise.all([renderDaily(),renderFeed(),renderHealth(),renderFinance(),renderDashboard(),renderSubscription()]);
    }catch(e){toast("مشكلة تحميل البيانات: "+e.message);}
  }
  function fillSelect(id,rows,value,label){const el=$(id);if(!el)return;const old=el.value;el.innerHTML='<option value="">اختر...</option>'+rows.map(r=>`<option value="${esc(r[value])}">${esc(r[label])}</option>`).join("");if(rows.some(r=>r[value]===old))el.value=old;}
  function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  async function insert(table,obj){const {error}=await supa.from(table).insert(obj);if(error)throw error;toast("تم الحفظ بنجاح");await refreshAll();}
  function renderFarms(){
    $("farmsList").innerHTML=farms.length?farms.map(f=>`<div class="item-card"><div><b>${esc(f.name)}</b><small>${esc(f.location||"بدون موقع")} — ${barns.filter(b=>b.farm_id===f.id).length} عنبر</small></div></div>`).join(""):"لا توجد مزارع.";
    $("statFarms").textContent=farms.length;$("statBarns").textContent=barns.length;
  }
  function renderFlocks(){$("flocksList").innerHTML=flocks.length?flocks.map(f=>`<div class="item-card"><div><b>${esc(f.name)}</b><small>${esc(barns.find(b=>b.id===f.barn_id)?.name||"عنبر")} — ${Number(f.initial_birds||0).toLocaleString("ar-EG")} كتكوت — ${esc(f.start_date||"")}</small></div><span class="pill">${esc(f.status||"نشطة")}</span></div>`).join(""):"لا توجد دورات.";$("statFlocks").textContent=flocks.filter(f=>f.status!=="منتهية").length;}
  $("farmForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("farms",{name:$("farmName").value.trim(),location:$("farmLocation").value.trim()||null});e.target.reset()}catch(x){toast(x.message)}});
  $("barnForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("barns",{farm_id:$("barnFarm").value,name:$("barnName").value.trim(),capacity:Number($("barnCapacity").value)});e.target.reset()}catch(x){toast(x.message)}});
  $("flockForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("flocks",{barn_id:$("flockBarn").value,name:$("flockName").value.trim(),initial_birds:Number($("flockChicks").value),start_date:$("flockDate").value,status:"نشطة"});e.target.reset()}catch(x){toast(x.message)}});
  $("dailyForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("daily_records",{flock_id:$("dailyFlock").value,record_date:$("dailyDate").value,age_days:num("ageDays"),deaths:num("deaths")||0,avg_weight_g:num("avgWeight"),temperature:num("temperature"),humidity:num("humidity"),water_liters:num("water"),feed_kg:num("feedUsed"),notes:$("dailyNotes").value.trim()||null});e.target.reset();$("dailyDate").value=today;$("deaths").value=0}catch(x){toast(x.message)}});
  $("feedForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("feed_transactions",{farm_id:$("feedFarm").value,transaction_type:$("feedType").value,feed_name:$("feedName").value.trim(),quantity_kg:Number($("feedQty").value),unit_price:num("feedPrice"),transaction_date:$("feedDate").value});e.target.reset();$("feedDate").value=today}catch(x){toast(x.message)}});
  $("healthForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("health_records",{flock_id:$("healthFlock").value,record_date:$("healthDate").value,record_type:$("healthType").value,product_name:$("healthName").value.trim(),notes:$("healthNotes").value.trim()||null});e.target.reset();$("healthDate").value=today}catch(x){toast(x.message)}});
  $("financeForm").addEventListener("submit",async e=>{e.preventDefault();try{await insert("financial_transactions",{farm_id:$("financeFarm").value,transaction_type:$("financeType").value,description:$("financeDesc").value.trim(),amount:Number($("financeAmount").value),transaction_date:$("financeDate").value,party_name:$("financeParty").value.trim()||null});e.target.reset();$("financeDate").value=today}catch(x){toast(x.message)}});
  function num(id){const v=$(id).value;return v===""?null:Number(v)}
  function tableHtml(rows,cols){if(!rows.length)return "لا توجد سجلات.";return `<table><thead><tr>${cols.map(c=>`<th>${c[1]}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td>${esc(c[2](r))}</td>`).join("")}</tr>`).join("")}</tbody></table>`}
  async function renderDaily(){const r=await getRows("daily_records","record_date");$("dailyList").innerHTML=tableHtml(r,[["date","التاريخ",x=>x.record_date],["flock","الدورة",x=>flocks.find(f=>f.id===x.flock_id)?.name||"—"],["deaths","النفوق",x=>x.deaths],["weight","الوزن جم",x=>x.avg_weight_g??"—"],["temp","الحرارة",x=>x.temperature??"—"],["feed","العلف كجم",x=>x.feed_kg??"—"]]);$("statDeaths").textContent=r.reduce((s,x)=>s+Number(x.deaths||0),0).toLocaleString("ar-EG");$("recentRecords").innerHTML=r.length?tableHtml(r.slice(0,5),[["date","التاريخ",x=>x.record_date],["flock","الدورة",x=>flocks.find(f=>f.id===x.flock_id)?.name||"—"],["deaths","النفوق",x=>x.deaths],["weight","الوزن",x=>x.avg_weight_g??"—"]]):"لا توجد سجلات بعد."}
  async function renderFeed(){const r=await getRows("feed_transactions","transaction_date");$("feedList").innerHTML=tableHtml(r,[["date","التاريخ",x=>x.transaction_date],["farm","المزرعة",x=>farms.find(f=>f.id===x.farm_id)?.name||"—"],["type","الحركة",x=>x.transaction_type],["name","العلف",x=>x.feed_name],["qty","الكمية كجم",x=>x.quantity_kg],["price","سعر الكيلو",x=>x.unit_price??"—"]])}
  async function renderHealth(){const r=await getRows("health_records","record_date");$("healthList").innerHTML=tableHtml(r,[["date","التاريخ",x=>x.record_date],["flock","الدورة",x=>flocks.find(f=>f.id===x.flock_id)?.name||"—"],["type","النوع",x=>x.record_type],["name","المنتج",x=>x.product_name],["notes","ملاحظات",x=>x.notes||"—"]])}
  async function renderFinance(){const r=await getRows("financial_transactions","transaction_date");$("financeList").innerHTML=tableHtml(r,[["date","التاريخ",x=>x.transaction_date],["farm","المزرعة",x=>farms.find(f=>f.id===x.farm_id)?.name||"—"],["type","العملية",x=>x.transaction_type],["desc","البيان",x=>x.description],["amount","المبلغ جنيه",x=>Number(x.amount).toLocaleString("ar-EG")],["party","الطرف",x=>x.party_name||"—"]])}
  async function renderDashboard(){ $("statFarms").textContent=farms.length;$("statBarns").textContent=barns.length;$("statFlocks").textContent=flocks.filter(f=>f.status!=="منتهية").length;}
  async function renderSubscription(){
    const {data,error}=await supa.from("my_subscription_status").select("*").maybeSingle();
    if(error){$("subscriptionBadge").textContent="تعذر التحقق من الاشتراك";return;}
    if(!data){$("subscriptionBadge").textContent="لا يوجد اشتراك فعال";return;}
    $("subscriptionBadge").textContent=data.is_active?("اشتراك فعال حتى "+(data.ends_at||"")):"الاشتراك غير فعال";
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(()=>{});
  init();
})();