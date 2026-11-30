"use client";

import Link from "next/link";
import { CalendarDays, MapPin, Search, SlidersHorizontal, Users } from "lucide-react";

const events=[
{title:"AI & Machine Learning Summit",category:"Technical",date:"Dec 12",venue:"Innovation Hall",seats:120,color:"#4F46E5"},
{title:"Spring Cultural Night",category:"Cultural",date:"Dec 15",venue:"Main Auditorium",seats:240,color:"#DB2777"},
{title:"Inter-University Sports Meet",category:"Sports",date:"Dec 18",venue:"University Stadium",seats:500,color:"#0D9488"},
{title:"Career Fair 2026",category:"Career",date:"Dec 20",venue:"Innovation Hall",seats:180,color:"#7C3AED"},
{title:"Robotics Workshop",category:"Technical",date:"Dec 22",venue:"Engineering Lab",seats:60,color:"#2563EB"},
{title:"Community Service Day",category:"Social",date:"Jan 5",venue:"Central Campus",seats:150,color:"#059669"},
];
export default function EventsPage(){
return <main className="browse-page"><header className="browse-nav"><Link className="brand" href="/"><span className="brand-mark"><span/></span><span>UniVerse</span></Link><div><Link href="/login">Log in</Link><Link className="button button-primary" href="/register">Join UniVerse</Link></div></header>
<section className="browse-head"><span className="eyebrow">Campus calendar</span><h1>Discover university events</h1><p>Find experiences that inspire, challenge, and connect you.</p></section>
<section className="browse-content"><div className="searchbar"><Search size={18}/><input placeholder="Search events, societies, or venues"/><button><SlidersHorizontal size={16}/> Filters</button></div>
<div className="category-tabs">{["All","Academic","Cultural","Sports","Technical","Career","Social"].map((x,i)=><button className={i===0?"active":""} key={x}>{x}</button>)}</div>
<div className="results-row"><strong>{events.length} events</strong><select aria-label="Sort events"><option>Earliest date</option><option>Latest date</option><option>Alphabetical</option></select></div>
<div className="browse-grid">{events.map(e=><article className="browse-card" key={e.title}><div className="browse-art" style={{background:`linear-gradient(135deg,${e.color},#0F172A)`}}><span>{e.category}</span></div><div className="browse-body"><h3>{e.title}</h3><p><CalendarDays size={15}/> {e.date}, 2026</p><p><MapPin size={15}/> {e.venue}</p><div><span><Users size={15}/> {e.seats} seats</span><Link href="/login">Register</Link></div></div></article>)}</div></section></main>
}
