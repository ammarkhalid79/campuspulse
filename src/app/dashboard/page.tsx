"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Certificate, LayoutDashboard, Menu, Bell, Settings, Ticket, Users, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function DashboardPage(){
 const [open,setOpen]=useState(false);
 const [authenticated,setAuthenticated]=useState(false);
 const router=useRouter();
 useEffect(()=>{
  const supabase=createClient();
  supabase.auth.getSession().then(({data})=>{
   if(data.session) setAuthenticated(true);
   else router.replace("/login");
  });
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
   if(!session) router.replace("/login");
  });
  return ()=>subscription.unsubscribe();
 },[router]);
 const metrics: Array<[typeof Users, string, string, string, string]> = [
  [Users,"2,418","Total users","#EEF2FF","#4F46E5"],
  [CalendarDays,"48","Total events","#ECFDF5","#059669"],
  [Ticket,"1,286","Registrations","#FFF7ED","#EA580C"],
  [Certificate,"864","Certificates","#FDF2F8","#DB2777"],
 ];
 if(!authenticated) return <main className="auth-page"><section className="auth-panel">Checking your session…</section></main>;
 return <main className="dashboard"><aside className={open?"sidebar open":"sidebar"}><Link className="brand sidebar-brand" href="/"><span className="brand-mark"><span/></span><span>UniVerse</span></Link><nav><span className="nav-label">Workspace</span><Link className="active" href="/dashboard"><LayoutDashboard size={18}/>Overview</Link><Link href="/dashboard/events"><CalendarDays size={18}/>Events</Link><Link href="/dashboard/registrations"><Ticket size={18}/>Registrations</Link><Link href="/dashboard/users"><Users size={18}/>People</Link><Link href="/dashboard/certificates"><Certificate size={18}/>Certificates</Link><span className="nav-label">Account</span><Link href="/dashboard/notifications"><Bell size={18}/>Notifications</Link><Link href="/dashboard/settings"><Settings size={18}/>Settings</Link></nav></aside>
 <section className="dash-main"><header className="dash-top"><button className="mobile-menu" onClick={()=>setOpen(!open)} aria-label="Toggle navigation"><Menu size={20}/></button><div><span>Dashboard / Overview</span><h1>Good morning, Alex</h1></div><div className="dash-actions"><label><Search size={16}/><input placeholder="Search"/></label><button aria-label="Notifications"><Bell size={18}/></button><span className="avatar">AS</span></div></header>
 <div className="dash-content"><div className="metric-grid">{metrics.map(([Icon,value,label,bg,fg])=><article className="metric" key={label}><span style={{background:bg,color:fg}}><Icon size={20}/></span><div><small>{label}</small><strong>{value}</strong><em>+12.5% this month</em></div></article>)}</div>
 <div className="dash-grid"><article className="panel chart-panel"><div className="panel-head"><div><small>Analytics</small><h3>Event registrations</h3></div><select><option>Last 6 months</option></select></div><div className="bar-chart">{[42,58,48,76,64,88].map((h,i)=><div key={i}><span style={{height:`${h}%`}}/><small>{["Jul","Aug","Sep","Oct","Nov","Dec"][i]}</small></div>)}</div></article>
 <article className="panel"><div className="panel-head"><div><small>Live status</small><h3>Upcoming events</h3></div><Link href="/dashboard/events">View all</Link></div>{["AI & ML Summit","Cultural Night","Sports Meet"].map((x,i)=><div className="list-row" key={x}><span className={`list-dot dot-${i}`}/><div><strong>{x}</strong><small>{["Dec 12","Dec 15","Dec 18"][i]} · {["Innovation Hall","Auditorium","Stadium"][i]}</small></div><b>{[128,240,500][i]}</b></div>)}</article></div>
 <article className="panel table-panel"><div className="panel-head"><div><small>Recent activity</small><h3>Event registrations</h3></div><button className="button button-primary"><Plus size={16}/> Create event</button></div><table><thead><tr><th>Student</th><th>Event</th><th>Date</th><th>Status</th></tr></thead><tbody>{[["Sophia Ahmed","AI & ML Summit","Nov 28","Confirmed"],["Noah Williams","Cultural Night","Nov 28","Waitlisted"],["Mia Chen","Career Fair","Nov 27","Confirmed"]].map(r=><tr key={r[0]}>{r.map((c,i)=><td key={c}>{i===3?<span className={c==="Confirmed"?"status confirmed":"status waitlisted"}>{c}</span>:c}</td>)}</tr>)}</tbody></table></article></div></section></main>
}
