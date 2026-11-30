import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Users, Trophy, Palette, Briefcase, Microscope, Music } from "lucide-react";

const events = [
  { title: "AI & Machine Learning Summit", category: "Technology", date: "Dec 12", time: "10:00 AM", venue: "Innovation Hall", color: "from-indigo-500 to-violet-600", icon: Microscope, seats: "120 seats" },
  { title: "Spring Cultural Night", category: "Cultural", date: "Dec 15", time: "6:30 PM", venue: "Main Auditorium", color: "from-fuchsia-500 to-pink-600", icon: Music, seats: "240 seats" },
  { title: "Inter-University Sports Meet", category: "Sports", date: "Dec 18", time: "8:00 AM", venue: "University Stadium", color: "from-teal-500 to-emerald-600", icon: Trophy, seats: "Open" },
];

const categories = [
  { name: "Academic", icon: Microscope, count: 18, color: "bg-indigo-50 text-indigo-700" },
  { name: "Cultural", icon: Palette, count: 12, color: "bg-pink-50 text-pink-700" },
  { name: "Sports", icon: Trophy, count: 9, color: "bg-teal-50 text-teal-700" },
  { name: "Technical", icon: Briefcase, count: 15, color: "bg-violet-50 text-violet-700" },
];

export default function Home() {
  return (
    <main>
      <header className="nav-shell">
        <Link className="brand" href="/" aria-label="UniVerse home">
          <span className="brand-mark"><span /></span>
          <span>UniVerse</span>
        </Link>
        <nav className="nav-links" aria-label="Primary navigation">
          <Link href="/events">Events</Link>
          <Link href="/#categories">Categories</Link>
          <Link href="/#how">How it works</Link>
        </nav>
        <div className="nav-actions">
          <Link className="button button-ghost" href="/login">Log in</Link>
          <Link className="button button-primary" href="/register">Join UniVerse</Link>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">University life, all in one place</span>
          <h1>Discover. Participate. <span>Connect.</span></h1>
          <p>Explore university events, meet your community, and turn every campus moment into an opportunity.</p>
          <div className="hero-actions">
            <Link className="button button-primary button-large" href="/events">Explore events <ArrowRight size={18} /></Link>
            <Link className="button button-light button-large" href="/register">Create account</Link>
          </div>
        </div>
        <div className="hero-visual" aria-label="Featured university event preview">
          <div className="visual-orbit orbit-one" />
          <div className="visual-orbit orbit-two" />
          <div className="feature-card">
            <div className="feature-art">
              <div className="art-grid" />
              <div className="art-badge"><Microscope size={28} /></div>
              <span className="art-status">Registration open</span>
            </div>
            <div className="feature-content">
              <span className="category-label">Technology</span>
              <h3>Future of Technology Expo</h3>
              <div className="feature-meta"><span><CalendarDays size={16} /> Dec 12, 2026</span><span><MapPin size={16} /> Innovation Hall</span></div>
            </div>
          </div>
          <div className="floating-stat stat-one"><Users size={18} /><strong>2.4k</strong><span>students</span></div>
          <div className="floating-stat stat-two"><CalendarDays size={18} /><strong>48</strong><span>this month</span></div>
        </div>
      </section>

      <section className="section upcoming">
        <div className="section-heading">
          <div><span className="eyebrow">Coming up</span><h2>Upcoming events</h2></div>
          <Link href="/events">View all events <ArrowRight size={16} /></Link>
        </div>
        <div className="event-grid">
          {events.map((event) => {
            const Icon = event.icon;
            return (
              <article className="event-card" key={event.title}>
                <div className={`event-art bg-gradient-to-br ${event.color}`}><Icon size={38} /><span>{event.category}</span></div>
                <div className="event-body">
                  <div className="date-chip"><strong>{event.date.split(" ")[1]}</strong><span>{event.date.split(" ")[0]}</span></div>
                  <h3>{event.title}</h3>
                  <p><CalendarDays size={15} /> {event.time}</p>
                  <p><MapPin size={15} /> {event.venue}</p>
                  <div className="event-footer"><span><Users size={15} /> {event.seats}</span><Link href="/events">Details</Link></div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section" id="categories">
        <div className="section-heading"><div><span className="eyebrow">Explore</span><h2>Browse by category</h2></div></div>
        <div className="category-grid">
          {categories.map((category) => {
            const Icon = category.icon;
            return <Link className="category-card" href="/events" key={category.name}><span className={category.color}><Icon size={22} /></span><div><strong>{category.name}</strong><small>{category.count} events</small></div><ArrowRight size={17} /></Link>;
          })}
        </div>
      </section>

      <section className="stats-strip">
        <div><strong>2,400+</strong><span>Active students</span></div>
        <div><strong>48</strong><span>Monthly events</span></div>
        <div><strong>26</strong><span>Student societies</span></div>
        <div><strong>92%</strong><span>Attendance rate</span></div>
      </section>

      <section className="section how" id="how">
        <div className="section-heading centered"><div><span className="eyebrow">Simple and seamless</span><h2>How UniVerse works</h2></div></div>
        <div className="steps">
          <div><span>01</span><h3>Discover</h3><p>Find events that match your interests, department, and schedule.</p></div>
          <div><span>02</span><h3>Register</h3><p>Reserve your seat in seconds and receive a secure QR ticket.</p></div>
          <div><span>03</span><h3>Participate</h3><p>Check in, attend, and stay connected with your campus community.</p></div>
        </div>
      </section>

      <footer>
        <Link className="brand brand-footer" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link>
        <p>Discover. Participate. Connect.</p>
        <div><Link href="/events">Events</Link><Link href="/login">Sign in</Link><Link href="/register">Register</Link></div>
        <small>© 2026 UniVerse University</small>
      </footer>
    </main>
  );
}
