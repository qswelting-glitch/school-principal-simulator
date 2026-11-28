import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type Building = { id:number; name:string; cost:number; x:number; z:number; color:string; kind:string };
type CatalogItem = { name:string; cost:number; color:string; kind:string; income:number; capacity:number };
type GameSave = { version:number; money:number; day:number; clock:string; students:number; teachers:number; buildings:Building[]; reputation:number };

const catalog:CatalogItem[] = [
  {name:"Ruang Kelas",cost:5000,color:"#f3bd55",kind:"class",income:450,capacity:30},
  {name:"Kantor Kepala Sekolah",cost:8000,color:"#6b9be8",kind:"office",income:250,capacity:0},
  {name:"Perpustakaan",cost:9000,color:"#55b98d",kind:"library",income:350,capacity:0},
  {name:"Kantin",cost:6500,color:"#e78370",kind:"canteen",income:600,capacity:0},
  {name:"Laboratorium",cost:12000,color:"#a68be5",kind:"lab",income:500,capacity:24},
  {name:"Lapangan Olahraga",cost:10000,color:"#62a96d",kind:"field",income:200,capacity:0},
  {name:"Toilet",cost:3500,color:"#83a6b7",kind:"toilet",income:100,capacity:0},
  {name:"Ruang Guru",cost:7000,color:"#d59b62",kind:"staff",income:250,capacity:0}
];

const SAVE_KEY = "school-principal-simulator-save-v2";

function makeBuilding(item:CatalogItem|Building,x:number,z:number,id:number){
  const root=new THREE.Group();
  const material=(color:string,roughness=0.86)=>new THREE.MeshStandardMaterial({color,roughness});
  const base=new THREE.Mesh(new THREE.BoxGeometry(3.9,.24,3.25),material("#ded9c9"));
  base.position.y=.12; base.receiveShadow=true; root.add(base);
  const body=new THREE.Mesh(new THREE.BoxGeometry(3.45,1.9,2.8),material(item.color));
  body.position.y=1.18; body.castShadow=true; body.receiveShadow=true; root.add(body);
  const roofColor=item.kind==="field"?"#4c965e":"#9e5145";
  const roof=new THREE.Mesh(new THREE.BoxGeometry(3.72,.25,3.05),material(roofColor));
  roof.position.y=2.25; roof.castShadow=true; root.add(roof);
  const door=new THREE.Mesh(new THREE.BoxGeometry(.58,1.12,.09),material("#694b37"));
  door.position.set(0,.69,1.445); root.add(door);
  for(let side=-1;side<=1;side+=2){
    const win=new THREE.Mesh(new THREE.BoxGeometry(.62,.58,.07),new THREE.MeshStandardMaterial({color:"#bde9f2",metalness:.12,roughness:.25}));
    win.position.set(side*1.05,1.43,1.45); root.add(win);
    const frame=new THREE.Mesh(new THREE.BoxGeometry(.7,.07,.09),material("#f5f0dc"));
    frame.position.set(side*1.05,1.43,1.49); root.add(frame);
  }
  const sign=new THREE.Mesh(new THREE.BoxGeometry(1.45,.28,.08),material("#fff0c5"));
  sign.position.set(0,2.02,1.48); root.add(sign);
  root.position.set(x,0,z);
  root.userData={label:item.name,id};
  return root;
}

function makePerson(color:string,role:string,phase:number){
  const group=new THREE.Group();
  const cloth=new THREE.MeshStandardMaterial({color,roughness:.9});
  const skin=new THREE.MeshStandardMaterial({color:"#d9a47e",roughness:.95});
  const dark=new THREE.MeshStandardMaterial({color:"#29364a",roughness:.95});
  const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.22,.42,4,7),cloth);
  torso.position.y=.86; torso.castShadow=true; group.add(torso);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.19,10,8),skin);
  head.position.y=1.32; head.castShadow=true; group.add(head);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.195,10,7,0,Math.PI*2,0,Math.PI*.52),dark);
  hair.position.y=1.4; group.add(hair);
  const limbs:THREE.Mesh[]=[];
  for(const side of [-1,1]){
    const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.07,.34,3,6),skin);
    arm.position.set(side*.29,.89,0); arm.rotation.z=side*-.16; group.add(arm); limbs.push(arm);
    const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.085,.34,3,6),dark);
    leg.position.set(side*.12,.35,0); group.add(leg); limbs.push(leg);
  }
  group.userData={phase,limbs,role};
  return group;
}

export default function App(){
  const mount=useRef<HTMLDivElement>(null);
  const game=useRef<any>(null);
  const [loading,setLoading]=useState(true),[progress,setProgress]=useState(0);
  const [money,setMoney]=useState(50000),[day,setDay]=useState(1),[clock,setClock]=useState("07:00");
  const [students,setStudents]=useState(18),[teachers,setTeachers]=useState(3),[reputation,setReputation]=useState(50);
  const [buildings,setBuildings]=useState<Building[]>([]);
  const [selected,setSelected]=useState("Pilih bangunan atau warga sekolah");
  const [notice,setNotice]=useState("Selamat datang, Kepala Sekolah!");
  const [placing,setPlacing]=useState(false),[panel,setPanel]=useState("overview");
  const [sound,setSound]=useState(true);
  const totalCapacity=useMemo(()=>buildings.reduce((n,b)=>n+(catalog.find(c=>c.kind===b.kind)?.capacity||0),0),[buildings]);
  const classCount=buildings.filter(b=>b.kind==="class").length;
  const income=buildings.reduce((n,b)=>n+(catalog.find(c=>c.kind===b.kind)?.income||0),0)+students*30;
  const notify=useCallback((message:string)=>setNotice(message),[]);

  useEffect(()=>{
    setProgress(6);
    try{(window.screen.orientation as any)?.lock?.("landscape")?.catch?.(()=>{});}catch{}
  },[]);

  useEffect(()=>{
    const host=mount.current;if(!host)return;
    const scene=new THREE.Scene();
    scene.background=new THREE.Color("#a9d9ef");
    scene.fog=new THREE.Fog("#a9d9ef",48,115);
    const camera=new THREE.PerspectiveCamera(43,host.clientWidth/host.clientHeight,.1,240);
    camera.position.set(18,22,23);
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"high-performance"});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.45));
    renderer.setSize(host.clientWidth,host.clientHeight);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.075;
    controls.rotateSpeed=.62;controls.panSpeed=.72;controls.zoomSpeed=.85;
    controls.maxPolarAngle=Math.PI/2.12;controls.minDistance=10;controls.maxDistance=48;
    scene.add(new THREE.HemisphereLight(0xffffff,0x78946d,2.05));
    const sun=new THREE.DirectionalLight(0xfff1d7,2.2);sun.position.set(-15,25,15);sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-32;sun.shadow.camera.right=32;sun.shadow.camera.top=32;sun.shadow.camera.bottom=-32;scene.add(sun);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(58,52),new THREE.MeshStandardMaterial({color:"#83bd76",roughness:1}));
    ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
    const grid=new THREE.GridHelper(48,24,"#61935b","#77a66d");grid.position.y=.018;scene.add(grid);
    const road=new THREE.Mesh(new THREE.PlaneGeometry(58,5.5),new THREE.MeshStandardMaterial({color:"#535e68",roughness:1}));
    road.rotation.x=-Math.PI/2;road.position.set(0,.025,-24);scene.add(road);
    for(let i=-27;i<=27;i+=4){const dash=new THREE.Mesh(new THREE.BoxGeometry(2,.025,.13),new THREE.MeshBasicMaterial({color:"#f6e5a5"}));dash.position.set(i,.06,-24);scene.add(dash);}
    const curb=new THREE.Mesh(new THREE.BoxGeometry(58,.18,.22),new THREE.MeshStandardMaterial({color:"#e2dfd2"}));curb.position.set(0,.1,-20.9);scene.add(curb);
    // Small town buildings beyond the school boundary.
    for(let i=0;i<10;i++){
      const x=-27+(i%5)*13.5,z=18+Math.floor(i/5)*7;
      const h=2.6+(i%3)*.8;
      const block=new THREE.Mesh(new THREE.BoxGeometry(5,h,4.5),new THREE.MeshStandardMaterial({color:["#d8b78f","#c8d2d8","#d9a49a","#b9c8a2"][i%4]}));
      block.position.set(x,h/2,z);block.castShadow=true;scene.add(block);
      const roof=new THREE.Mesh(new THREE.ConeGeometry(3.6,1.5,4),new THREE.MeshStandardMaterial({color:"#9c5b4b"}));
      roof.position.set(x,h+.7,z);roof.rotation.y=Math.PI/4;scene.add(roof);
    }
    // Trees and shrubs around the playable area.
    for(let i=0;i<18;i++){
      const x=-27+(i%9)*6.7,z=i<9?13:25;
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.14,.23,1.2,7),new THREE.MeshStandardMaterial({color:"#805332"}));
      trunk.position.set(x,.6,z);trunk.castShadow=true;scene.add(trunk);
      const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.05,1),new THREE.MeshStandardMaterial({color:i%2?"#399653":"#59aa5b"}));
      crown.position.set(x,1.85,z);crown.castShadow=true;scene.add(crown);
    }
    // Procedural clouds: lightweight, no external downloads required.
    const clouds:THREE.Group[]=[];
    for(let i=0;i<5;i++){
      const cloud=new THREE.Group();
      for(let j=0;j<4;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(.75+(j%2)*.18,9,7),new THREE.MeshStandardMaterial({color:"#ffffff",roughness:1}));puff.position.set((j-1.5)*.75,(j%2)*.22,0);cloud.add(puff);}
      cloud.position.set(-25+i*13,13+(i%2)*2,-18+(i%3)*8);scene.add(cloud);clouds.push(cloud);
    }
    const npcGroup=new THREE.Group();scene.add(npcGroup);
    const npcs:any[]=[];
    const palette=["#4e83cf","#e2a64c","#d76e85","#4cae9c","#a58be8","#d58a54","#6d9fd2","#ca718c"];
    for(let i=0;i<8;i++){
      const person=makePerson(palette[i],i===0?"Guru":"Siswa",i*1.7);
      person.position.set(-8+(i%4)*5,0,4+Math.floor(i/4)*3);npcGroup.add(person);
      npcs.push({person,origin:person.position.clone(),phase:i*1.7,speed:.45+(i%3)*.08});
    }
    const buildingGroup=new THREE.Group();scene.add(buildingGroup);
    const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    const click=(e:PointerEvent)=>{
      const rect=renderer.domElement.getBoundingClientRect();
      pointer.x=((e.clientX-rect.left)/rect.width)*2-1;pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;
      ray.setFromCamera(pointer,camera);
      if(game.current?.placing){
        const point=new THREE.Vector3();
        if(ray.ray.intersectPlane(floor,point))game.current.place(point.x,point.z);
        return;
      }
      const hits=ray.intersectObjects(buildingGroup.children,true);
      if(hits.length){let obj:any=hits[0].object;while(obj.parent&&obj.parent!==buildingGroup)obj=obj.parent;setSelected(obj.userData.label||"Bangunan sekolah");return;}
      const people=ray.intersectObjects(npcGroup.children,true);
      if(people.length){const parent=people[0].object.parent;setSelected((parent?.userData.role||"Siswa")+" sekolah\nStatus: Beraktivitas di lingkungan sekolah");return;}
      setSelected("Area sekolah kosong");
    };
    renderer.domElement.addEventListener("pointerdown",click);
    const cancel=(e:MouseEvent)=>{e.preventDefault();if(game.current?.placing)game.current.cancel();};
    renderer.domElement.addEventListener("contextmenu",cancel);
    const addVisual=(b:Building)=>{const item=catalog.find(c=>c.kind===b.kind)||catalog[0];buildingGroup.add(makeBuilding({...item,name:b.name,color:b.color},b.x,b.z,b.id));};
    game.current={scene,buildingGroup,placing:false,place:(_:number,__:number)=>{},cancel:()=>{} ,addVisual};
    let raf=0;let previous=0;
    // Load selected real Kenney CC0 GLB models locally from the bundled APK.
    let assetsCancelled=false;
    let loadingTimer=0;
    const loader=new GLTFLoader();
    const assetBase=import.meta.env.BASE_URL+"assets/kenney/";
    const loadModel=async(path:string)=> (await loader.loadAsync(assetBase+path)).scene;
    const fitted=(source:THREE.Object3D,height:number)=>{
      const wrapper=new THREE.Group();
      const model=source.clone(true);
      const bounds=new THREE.Box3().setFromObject(model);
      const size=bounds.getSize(new THREE.Vector3());
      const center=bounds.getCenter(new THREE.Vector3());
      const scale=height/Math.max(size.y,.001);
      model.scale.setScalar(scale);
      model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
      model.traverse((object:any)=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
      wrapper.add(model);
      return wrapper;
    };
    const loadCampusAssets=async()=>{
      try{
        setProgress(12);
        const [treeModel,houseA,houseB,maleModel,femaleModel,benchModel]=await Promise.all([
          loadModel("packs/nature-kit/tree-oak.glb"),
          loadModel("packs/city-kit-suburban/building-type-a.glb"),
          loadModel("packs/city-kit-suburban/building-type-f.glb"),
          loadModel("packs/mini-characters/character-male-a.glb"),
          loadModel("packs/mini-characters/character-female-a.glb"),
          loadModel("packs/furniture-kit/bench.glb")
        ]);
        if(assetsCancelled)return;
        setProgress(62);
        for(let i=0;i<14;i++){
          const tree=fitted(treeModel,4.6+(i%3)*.35);
          tree.position.set(-25+(i%7)*8.2,0,i<7?14:24);
          scene.add(tree);
        }
        for(let i=0;i<8;i++){
          const source=i%2?houseA:houseB;
          const house=fitted(source,5.5+(i%3)*.6);
          house.position.set(-27+(i%4)*18,0,31+Math.floor(i/4)*5);
          scene.add(house);
        }
        npcs.forEach((npc:any,index:number)=>{
          const replacement=fitted(index%2?femaleModel:maleModel,2.15);
          replacement.position.copy(npc.person.position);
          npcGroup.remove(npc.person);
          npcGroup.add(replacement);
          npc.person=replacement;
        });
        for(let i=0;i<4;i++){
          const bench=fitted(benchModel,.8);
          bench.position.set(-6+i*4,0,-7);
          bench.rotation.y=Math.PI;
          scene.add(bench);
        }
        setProgress(92);
      }catch(error){
        console.warn("Kenney asset loading fallback:",error);
        if(!assetsCancelled)setNotice("Sebagian model 3D tidak termuat; mode cadangan tetap aktif.");
      }finally{
        if(!assetsCancelled){
          setProgress(100);
          loadingTimer=window.setTimeout(()=>setLoading(false),300);
        }
      }
    };
    void loadCampusAssets();
    const animate=(t:number)=>{
      raf=requestAnimationFrame(animate);
      const dt=Math.min((t-previous)/1000,.05);previous=t;
      npcs.forEach((n:any)=>{
        const x=n.origin.x+Math.sin(t*.00022*n.speed+n.phase)*2.5;
        const z=n.origin.z+Math.cos(t*.00018*n.speed+n.phase)*1.5;
        const dx=x-n.person.position.x,dz=z-n.person.position.z;
        n.person.position.set(x,0,z);n.person.rotation.y=Math.atan2(dx,dz);
        const limbs=n.person.userData.limbs as THREE.Mesh[]|undefined;
        if(limbs)limbs.forEach((limb:THREE.Mesh,index:number)=>{limb.rotation.x=Math.sin(t*.006*n.speed+n.phase+(index%2)*Math.PI)*.48;});
        else n.person.position.y=.035+Math.abs(Math.sin(t*.006+n.phase))*.035;
      });
      clouds.forEach((c,i)=>{c.position.x+=dt*.32;if(c.position.x>32)c.position.x=-32;});
      controls.update();renderer.render(scene,camera);
    };
    animate(0);
    const resize=()=>{if(!host.clientWidth||!host.clientHeight)return;camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight);};
    window.addEventListener("resize",resize);
    const observer=new ResizeObserver(resize);observer.observe(host);
    return()=>{
      assetsCancelled=true;window.clearTimeout(loadingTimer);
      cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener("resize",resize);
      renderer.domElement.removeEventListener("pointerdown",click);renderer.domElement.removeEventListener("contextmenu",cancel);
      controls.dispose();renderer.dispose();scene.traverse(o=>{if((o as THREE.Mesh).isMesh){const m=o as THREE.Mesh;m.geometry.dispose();const mats=Array.isArray(m.material)?m.material:[m.material];mats.forEach(v=>v.dispose());}});
      if(host.contains(renderer.domElement))host.removeChild(renderer.domElement);
    };
  },[]);

  useEffect(()=>{
    if(!game.current?.buildingGroup)return;
    const group=game.current.buildingGroup as THREE.Group;
    while(group.children.length){const child=group.children[0] as THREE.Group;group.remove(child);}
    buildings.forEach(b=>game.current.addVisual(b));
  },[buildings]);

  const placeBuilding=(item:CatalogItem)=>{
    if(money<item.cost){notify("Uang sekolah tidak cukup untuk membangun ini.");return;}
    setMoney(v=>v-item.cost);
    game.current.pending=item;
    game.current.placing=true;
    game.current.cancel=()=>{setMoney(v=>v+item.cost);game.current.placing=false;setPlacing(false);notify("Penempatan dibatalkan. Uang dikembalikan.");};
    game.current.place=(x:number,z:number)=>{
      const px=Math.round(x/2)*2,pz=Math.round(z/2)*2;
      if(Math.abs(px)>19||pz<-17||pz>15){notify("Pilih area di dalam lahan sekolah.");return;}
      const occupied=buildings.some(b=>Math.abs(b.x-px)<3.8&&Math.abs(b.z-pz)<3.8);
      if(occupied){notify("Lokasi terlalu dekat dengan bangunan lain.");return;}
      const b:Building={id:Date.now(),name:item.name,cost:item.cost,x:px,z:pz,color:item.color,kind:item.kind};
      setBuildings(v=>[...v,b]);game.current.placing=false;setPlacing(false);setSelected(item.name);notify(item.name+" berhasil dibangun!");
    };
    setPlacing(true);notify("Klik area tanah untuk menempatkan "+item.name+". Klik kanan untuk membatalkan.");
  };

  const save=()=>{
    const data:GameSave={version:2,money,day,clock,students,teachers,buildings,reputation};
    try{localStorage.setItem(SAVE_KEY,JSON.stringify(data));notify("Progress sekolah berhasil disimpan di perangkat.");}
    catch{notify("Penyimpanan gagal. Periksa ruang penyimpanan browser.");}
  };
  const load=()=>{
    try{
      const raw=localStorage.getItem(SAVE_KEY);if(!raw){notify("Belum ada data simpanan.");return;}
      const d=JSON.parse(raw) as GameSave;
      if(!Array.isArray(d.buildings))throw new Error("save invalid");
      setMoney(d.money??50000);setDay(d.day??1);setClock(d.clock??"07:00");
      setStudents(d.students??18);setTeachers(d.teachers??3);setReputation(d.reputation??50);
      setBuildings(d.buildings);notify("Save berhasil dimuat, semua bangunan dipulihkan.");
    }catch{notify("Data save tidak valid atau rusak.");}
  };
  const recruitStudents=()=>{
    if(money<1500){notify("Dana tidak cukup untuk program penerimaan siswa.");return;}
    setMoney(v=>v-1500);setStudents(v=>v+5);setReputation(v=>Math.min(100,v+2));notify("5 siswa baru bergabung dengan sekolah!");
  };
  const hireTeacher=()=>{
    if(money<4000){notify("Dana tidak cukup untuk merekrut guru.");return;}
    setMoney(v=>v-4000);setTeachers(v=>v+1);notify("Guru baru berhasil direkrut.");
  };
  useEffect(()=>{
    const timer=window.setInterval(()=>{
      setClock(current=>{
        let [h,m]=current.split(":").map(Number);m+=5;
        if(m>=60){m=0;h++;}
        if(h>=24){
          h=0;setDay(d=>d+1);
          setMoney(v=>v+income);
          setReputation(v=>Math.min(100,Math.max(0,v+(classCount>0?1:-1))));
          setNotice("Hari baru! Pendapatan sekolah +Rp "+income.toLocaleString("id-ID")+".");
        }
        return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");
      });
    },1800);
    return()=>window.clearInterval(timer);
  },[income,classCount]);
  const toggleSound=()=>{setSound(v=>!v);notify(sound?"Suara dimatikan.":"Suara diaktifkan.");};

  return <main className="app">
    <div className="world" ref={mount}/>
    <header className="topbar">
      <div className="brand"><span className="logo">SP</span><div><b>SCHOOL PRINCIPAL</b><small>SIMULATOR AI 3D</small></div></div>
      <div className="stats">
        <span><i>Rp</i> {money.toLocaleString("id-ID")}</span>
        <span>★ {reputation}</span><span>♟ {students}</span><span>◷ Hari {day} · {clock}</span>
      </div>
    </header>
    <nav className="side-nav">
      <b>SEKOLAH</b>
      <button className={panel==="overview"?"active":""} onClick={()=>setPanel("overview")}>▦ Ringkasan</button>
      <button className={panel==="students"?"active":""} onClick={()=>setPanel("students")}>♟ Siswa</button>
      <button className={panel==="staff"?"active":""} onClick={()=>setPanel("staff")}>✎ Guru & Staf</button>
      <button onClick={save}>▣ Simpan</button><button onClick={load}>↻ Muat</button>
      <button onClick={toggleSound}>{sound?"♫ Suara ON":"♫ Suara OFF"}</button>
    </nav>
    <section className="build-panel">
      <div className="panel-heading"><b>KONSTRUKSI</b><small>Bangun fasilitas sekolah</small></div>
      <div className="building-list">{catalog.map(c=><button className="build-item" key={c.kind} onClick={()=>placeBuilding(c)}><i style={{background:c.color}}/><span><b>{c.name}</b><small>Rp {c.cost.toLocaleString("id-ID")}</small></span><strong>＋</strong></button>)}</div>
    </section>
    <section className="management-panel">
      {panel==="overview"&&<><b>RINGKASAN SEKOLAH</b><div className="metric-grid"><span><small>Siswa</small><strong>{students}</strong></span><span><small>Guru</small><strong>{teachers}</strong></span><span><small>Kapasitas</small><strong>{totalCapacity}</strong></span><span><small>Fasilitas</small><strong>{buildings.length}</strong></span></div><p>Pendapatan harian: <b>Rp {income.toLocaleString("id-ID")}</b></p><p>Kelas dibangun: <b>{classCount}</b></p></>}
      {panel==="students"&&<><b>MANAJEMEN SISWA</b><p>Jumlah siswa terdaftar: <strong>{students}</strong></p><p>Kapasitas fasilitas: <strong>{totalCapacity}</strong></p><button className="action" onClick={recruitStudents}>＋ Terima 5 siswa · Rp 1.500</button></>}
      {panel==="staff"&&<><b>GURU & STAF</b><p>Guru aktif: <strong>{teachers}</strong></p><p>Rasio siswa/guru: <strong>{(students/Math.max(teachers,1)).toFixed(1)} : 1</strong></p><button className="action" onClick={hireTeacher}>＋ Rekrut guru · Rp 4.000</button></>}
    </section>
    <div className="selection"><b>OBJEK DIPILIH</b><p>{selected}</p><small>{buildings.length} fasilitas sudah dibangun</small></div>
    <div className="notice">{notice}</div>
    <div className="camera-hint">Seret untuk memutar / geser · Cubit atau scroll untuk zoom</div>
    {placing&&<div className="placing">MODE KONSTRUKSI — KETUK LOKASI DI TANAH</div>}
    <div className="portrait-warning"><div><b>PUTAR PERANGKAT</b><p>Game ini dirancang untuk dimainkan dalam mode landscape.</p></div></div>
    {loading&&<div className="loading-screen"><div className="loading-card"><div className="loading-mark">SP</div><h1>SCHOOL PRINCIPAL</h1><p>Menyiapkan dunia sekolah 3D...</p><div className="progress-track"><i style={{width:progress+"%"}}/></div><small>{progress}% · Memuat lingkungan dan karakter</small></div></div>}
  </main>;
}
