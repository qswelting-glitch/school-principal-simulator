import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Building={id:number,name:string,cost:number,x:number,z:number,color:string};
const catalog=[
 {name:"Ruang Kelas",cost:5000,color:"#f5b942"},
 {name:"Kantor Kepala Sekolah",cost:8000,color:"#5c91e6"},
 {name:"Perpustakaan",cost:9000,color:"#49b58a"},
 {name:"Kantin",cost:6500,color:"#e77b68"},
 {name:"Laboratorium",cost:12000,color:"#a58be8"}
];
export default function App(){
 const mount=useRef<HTMLDivElement>(null), game=useRef<any>(null);
 const [money,setMoney]=useState(50000),[day,setDay]=useState(1),[clock,setClock]=useState("07:00");
 const [buildings,setBuildings]=useState<Building[]>([]),[selected,setSelected]=useState("Belum ada objek dipilih");
 const [mode,setMode]=useState(false),[notice,setNotice]=useState("Selamat datang, Kepala Sekolah!");
 const [students,setStudents]=useState(0);
 useEffect(()=>{
  const host=mount.current!; const scene=new THREE.Scene(); scene.background=new THREE.Color("#a8d8ed"); scene.fog=new THREE.Fog("#a8d8ed",35,90);
  const camera=new THREE.PerspectiveCamera(45,host.clientWidth/host.clientHeight,.1,200); camera.position.set(15,19,20);
  const renderer=new THREE.WebGLRenderer({antialias:true}); renderer.setPixelRatio(Math.min(devicePixelRatio,1.7)); renderer.setSize(host.clientWidth,host.clientHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; host.appendChild(renderer.domElement);
  const controls=new OrbitControls(camera,renderer.domElement); controls.target.set(0,0,0); controls.enableDamping=true; controls.maxPolarAngle=Math.PI/2.15; controls.minDistance=9; controls.maxDistance=42;
  scene.add(new THREE.HemisphereLight(0xffffff,0x78936a,2)); const sun=new THREE.DirectionalLight(0xffffff,2.1); sun.position.set(-10,20,12); sun.castShadow=true; sun.shadow.mapSize.set(1024,1024); scene.add(sun);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(48,42),new THREE.MeshStandardMaterial({color:"#8cc477"})); ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);
  const grid=new THREE.GridHelper(40,20,"#638e5c","#79a66c"); grid.position.y=.015; scene.add(grid);
  // Boundary, road and town scenery
  const road=new THREE.Mesh(new THREE.PlaneGeometry(48,5),new THREE.MeshStandardMaterial({color:"#59616a"})); road.rotation.x=-Math.PI/2; road.position.set(0,.025,-20); scene.add(road);
  for(let i=-20;i<=20;i+=4){const dash=new THREE.Mesh(new THREE.BoxGeometry(2,.03,.12),new THREE.MeshBasicMaterial({color:"#f4e7a1"}));dash.position.set(i,.06,-20);scene.add(dash);}
  for(let i=0;i<12;i++){const x=-22+(i%6)*8,z=14+Math.floor(i/6)*5; const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.22,1.2,7),new THREE.MeshStandardMaterial({color:"#805332"}));trunk.position.set(x,.6,z);scene.add(trunk);const crown=new THREE.Mesh(new THREE.SphereGeometry(.9,9,7),new THREE.MeshStandardMaterial({color:i%2?"#3d9955":"#58aa5b"}));crown.position.set(x,1.7,z);crown.castShadow=true;scene.add(crown);}
  const npcGroup=new THREE.Group();scene.add(npcGroup); const npcs:any[]=[];
  for(let i=0;i<3;i++){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.28,.65,4,8),new THREE.MeshStandardMaterial({color:["#4e83cf","#e2a64c","#d76e85"][i]}));body.position.y=.72;body.castShadow=true;g.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.23,12,10),new THREE.MeshStandardMaterial({color:"#e7b990"}));head.position.y=1.35;g.add(head);g.position.set(-4+i*4,0,4+i%2*2);npcGroup.add(g);npcs.push({g,phase:i*2,from:g.position.clone()});}
  const buildingGroup=new THREE.Group();scene.add(buildingGroup);
  const ray=new THREE.Raycaster(), pointer=new THREE.Vector2(); const floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const onClick=(e:PointerEvent)=>{const r=renderer.domElement.getBoundingClientRect();pointer.x=((e.clientX-r.left)/r.width)*2-1;pointer.y=-((e.clientY-r.top)/r.height)*2+1;ray.setFromCamera(pointer,camera);
   const hits=ray.intersectObjects(buildingGroup.children,true);if(hits.length){let o:any=hits[0].object;while(o.parent&&o.parent!==buildingGroup)o=o.parent;setSelected(o.userData.label||"Bangunan sekolah");return;}
   const nh=ray.intersectObjects(npcGroup.children,true);if(nh.length){setSelected("NPC: "+(nh[0].object.parent?.userData.name||"Siswa")+"\nAktivitas: Berjalan di area sekolah");return;}
   if(game.current?.placing){const p=new THREE.Vector3();if(ray.ray.intersectPlane(floor,p)){game.current.place(p.x,p.z);}}
   else setSelected("Area tanah kosong");
  };
  renderer.domElement.addEventListener("pointerdown",onClick);
  const cancelPlacement=(e:MouseEvent)=>{e.preventDefault();if(game.current?.placing){game.current.placing=false;setMode(false);setNotice("Penempatan dibatalkan. Biaya dikembalikan.");setMoney(v=>v+5000);}};
  renderer.domElement.addEventListener("contextmenu",cancelPlacement);
  let raf=0;const start=performance.now();const animate=(t:number)=>{raf=requestAnimationFrame(animate);const elapsed=(t-start)/1000;npcs.forEach((n,i)=>{n.g.position.x=n.from.x+Math.sin(elapsed*.45+n.phase)*2.3;n.g.position.z=n.from.z+Math.cos(elapsed*.38+n.phase)*1.5;n.g.rotation.y=Math.sin(elapsed*.45+n.phase)*.5;});controls.update();renderer.render(scene,camera);};animate(start);
  const resize=()=>{camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight);};window.addEventListener("resize",resize);
  game.current={scene,buildingGroup,place:(x:number,z:number)=>{},setPlace:(fn:any)=>game.current.place=fn};
  return()=>{cancelAnimationFrame(raf);window.removeEventListener("resize",resize);renderer.domElement.removeEventListener("pointerdown",onClick);renderer.domElement.removeEventListener("contextmenu",cancelPlacement);controls.dispose();renderer.dispose();host.removeChild(renderer.domElement);};
 },[]);
 const addBuilding=(item:any)=>{if(money<item.cost){setNotice("Uang tidak cukup!");return;}setMoney(v=>v-item.cost);const id=Date.now();const b:Building={id,name:item.name,cost:item.cost,x:0,z:0,color:item.color};setBuildings(v=>[...v,b]);setMode(true);setNotice("Klik area tanah untuk menempatkan "+item.name+". Klik kanan untuk membatalkan.");game.current.placing=true;game.current.place=(x:number,z:number)=>{const group=game.current.buildingGroup;const root=new THREE.Group();const base=new THREE.Mesh(new THREE.BoxGeometry(3.4,.25,2.8),new THREE.MeshStandardMaterial({color:"#d9d2bf"}));base.position.y=.13;root.add(base);const body=new THREE.Mesh(new THREE.BoxGeometry(3,1.9,2.4),new THREE.MeshStandardMaterial({color:item.color}));body.position.y=1.15;body.castShadow=true;body.receiveShadow=true;root.add(body);const roof=new THREE.Mesh(new THREE.BoxGeometry(3.25,.22,2.65),new THREE.MeshStandardMaterial({color:"#a94f43"}));roof.position.y=2.22;root.add(roof);const door=new THREE.Mesh(new THREE.BoxGeometry(.55,1.05,.08),new THREE.MeshStandardMaterial({color:"#684b39"}));door.position.set(0,.67,1.24);root.add(door);root.position.set(Math.round(x/2)*2,0,Math.round(z/2)*2);root.userData.label=item.name;group.add(root);game.current.placing=false;setMode(false);setSelected(item.name);setNotice(item.name+" berhasil dibangun!");};};
 const save=()=>{localStorage.setItem("school-save",JSON.stringify({money,day,buildings,students}));setNotice("Game berhasil disimpan di perangkat.");};
 const load=()=>{const s=localStorage.getItem("school-save");if(!s){setNotice("Belum ada save.");return;}const d=JSON.parse(s);setMoney(d.money);setDay(d.day);setStudents(d.students);setNotice("Data tersimpan ditemukan. Bangunan dapat dibangun ulang dari menu.");};
 useEffect(()=>{const t=setInterval(()=>{setClock(c=>{let [h,m]=c.split(":").map(Number);m+=5;if(m>=60){m=0;h++;}if(h>=24){h=0;setDay(d=>d+1);setMoney(v=>v+Math.max(0,students*100));}return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0");});},1500);return()=>clearInterval(t);},[students]);
 return <main className="app"><div className="world" ref={mount}/><header className="top"><div className="brand"><span className="logo">🏫</span><div><b>PRINCIPAL SIMULATOR</b><small>School Management 3D</small></div></div><div className="stats"><span>💰 Rp {money.toLocaleString("id-ID")}</span><span>⭐ 0</span><span>👨‍🎓 {students}</span><span>📅 Hari {day} · {clock}</span></div></header>
 <aside className="left"><b>MENU SEKOLAH</b><button onClick={()=>setNotice("Pilih bangunan di menu konstruksi.")}>▦ Ringkasan</button><button onClick={()=>setNotice("Manajemen siswa akan tersedia pada fase berikutnya.")}>♟ Siswa</button><button onClick={()=>setNotice("Manajemen guru akan tersedia pada fase berikutnya.")}>✎ Guru</button><button onClick={save}>💾 Simpan</button><button onClick={load}>↻ Muat</button></aside>
 <section className="build"><div className="build-head"><b>🔨 KONSTRUKSI</b><small>Bangun sekolahmu</small></div>{catalog.map(c=><button className="build-item" key={c.name} onClick={()=>addBuilding(c)}><i style={{background:c.color}}/><span><b>{c.name}</b><small>Rp {c.cost.toLocaleString("id-ID")}</small></span><strong>＋</strong></button>)}</section>
 <div className="info"><b>INFORMASI</b><p>{selected}</p><small>{buildings.length} bangunan dalam daftar konstruksi</small></div>
 <div className="notice">{notice}</div><div className="controls">Seret untuk menggeser · Scroll / cubit untuk zoom · Klik objek untuk memilih</div>
 {mode&&<div className="placing">MODE PENEMPATAN — Klik lokasi di tanah</div>}
 </main>;
}