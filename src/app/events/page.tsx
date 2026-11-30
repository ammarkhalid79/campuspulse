"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, MapPin, Search, SlidersHorizontal, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type EventRow = {
  id: string;
  title: string;
  description: string;
  banner_url: string | null;
  start_at: string;
  end_at: string;
  registration_deadline: string;
  capacity: number;
  registration_type: string;
  category: { name: string } | null;
  venue: { name: string; location: string } | null;
};

type Registration = {
  event_id: string;
  status: string;
  waitlist_position: number | null;
};

const colors = ["#4F46E5", "#DB2777", "#0D9488", "#7C3AED", "#2563EB", "#059669"];

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function oneRelation<T>(relation: T | T[] | null | undefined): T | null {
  return Array.isArray(relation) ? relation[0] ?? null : relation ?? null;
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("earliest");
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [busyEvent, setBusyEvent] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();

  const loadData = useCallback(async () => {
    const supabase = createClient();
    const [eventResult, categoryResult, authResult] = await Promise.all([
      supabase
        .from("events")
        .select("id,title,description,banner_url,start_at,end_at,registration_deadline,capacity,registration_type,category:categories(name),venue:venues(name,location)")
        .in("status", ["approved", "upcoming"])
        .gte("start_at", new Date().toISOString())
        .order("start_at", { ascending: true }),
      supabase.from("categories").select("name").order("name"),
      supabase.auth.getUser(),
    ]);

    if (eventResult.error) setMessage(`Could not load events: ${eventResult.error.message}`);
    else {
      setEvents((eventResult.data ?? []).map((event) => ({
        ...event,
        category: oneRelation(event.category),
        venue: oneRelation(event.venue),
      })) as EventRow[]);
    }
    if (categoryResult.error) setMessage(`Could not load event categories: ${categoryResult.error.message}`);
    else setCategories((categoryResult.data ?? []).map((item) => item.name));

    const user = authResult.data.user;
    setUserId(user?.id ?? "");
    if (user) {
      const [profileResult, registrationResult] = await Promise.all([
        supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
        supabase.from("registrations").select("event_id,status,waitlist_position").eq("student_id", user.id),
      ]);
      if (profileResult.error) setMessage(`Could not load your account: ${profileResult.error.message}`);
      else setRole(profileResult.data?.role ?? "");
      if (registrationResult.error) setMessage(`Could not load your registrations: ${registrationResult.error.message}`);
      else setRegistrations((registrationResult.data ?? []) as Registration[]);
    } else {
      setRole("");
      setRegistrations([]);
    }

    setCurrentTime(Date.now());
    setLoading(false);
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadData]);

  const visibleEvents = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const filtered = events.filter((event) => {
      const eventCategory = event.category?.name;
      const eventVenue = event.venue;
      const matchesCategory = category === "All" || eventCategory === category;
      const matchesSearch = !normalizedSearch || [
        event.title,
        event.description,
        eventCategory,
        eventVenue?.name,
        eventVenue?.location,
      ].some((value) => value?.toLocaleLowerCase().includes(normalizedSearch));
      return matchesCategory && matchesSearch;
    });

    return filtered.sort((a, b) => {
      if (sort === "latest") return Date.parse(b.start_at) - Date.parse(a.start_at);
      if (sort === "alphabetical") return a.title.localeCompare(b.title);
      return Date.parse(a.start_at) - Date.parse(b.start_at);
    });
  }, [category, events, search, sort]);

  async function register(event: EventRow) {
    if (!userId) {
      router.push("/login?redirect=%2Fevents");
      return;
    }
    if (role !== "student") {
      setMessage("Only active student accounts can register for events.");
      return;
    }

    setBusyEvent(event.id);
    setMessage("");
    const { error } = await createClient().rpc("register_for_event", { p_event_id: event.id });
    if (error) {
      setMessage(`Registration failed: ${error.message}`);
    } else {
      setMessage(`Your request for “${event.title}” was submitted.`);
      await loadData();
    }
    setBusyEvent("");
  }

  function registrationLabel(registration: Registration | undefined) {
    if (!registration) return "";
    if (registration.status === "waitlisted" && registration.waitlist_position) {
      return `Wait-listed · #${registration.waitlist_position}`;
    }
    return registration.status.replaceAll("_", " ");
  }

  return (
    <main className="browse-page">
      <header className="browse-nav">
        <Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link>
        <div>
          {userId ? <Link href="/dashboard">My dashboard</Link> : <Link href="/login">Log in</Link>}
          {!userId && <Link className="button button-primary" href="/register">Join UniVerse</Link>}
        </div>
      </header>
      <section className="browse-head"><span className="eyebrow">Campus calendar</span><h1>Discover university events</h1><p>Find experiences that inspire, challenge, and connect you.</p></section>
      <section className="browse-content">
        <div className="searchbar">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search events, societies, or venues" aria-label="Search events" />
          <SlidersHorizontal size={16} />
        </div>
        <div className="category-tabs">
          {["All", ...categories].map((item) => <button className={category === item ? "active" : ""} key={item} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        {message && <p className="dashboard-alert" role="status">{message}</p>}
        <div className="results-row">
          <strong>{loading ? "Loading events…" : `${visibleEvents.length} event${visibleEvents.length === 1 ? "" : "s"}`}</strong>
          <select aria-label="Sort events" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="earliest">Earliest date</option><option value="latest">Latest date</option><option value="alphabetical">Alphabetical</option>
          </select>
        </div>
        {loading ? <p className="empty-state">Loading upcoming campus events…</p> : visibleEvents.length === 0 ? <p className="empty-state">No upcoming events match your search. Try another category or search term.</p> : (
          <div className="browse-grid">
            {visibleEvents.map((event, index) => {
              const registration = registrations.find((item) => item.event_id === event.id);
              const hasActiveRegistration = registration && ["confirmed", "pending", "waitlisted"].includes(registration.status);
              const isOpen = currentTime > 0 && Date.parse(event.registration_deadline) > currentTime;
              return (
                <article className="browse-card" key={event.id}>
                  <div className="browse-art" style={event.banner_url ? { backgroundImage: `linear-gradient(135deg,rgba(15,23,42,.35),rgba(15,23,42,.85)),url("${event.banner_url}")`, backgroundSize: "cover", backgroundPosition: "center" } : { background: `linear-gradient(135deg,${colors[index % colors.length]},#0F172A)` }}>
                    <span>{event.category?.name ?? "Campus event"}</span>
                  </div>
                  <div className="browse-body">
                    <h3>{event.title}</h3>
                    <p><CalendarDays size={15} /> {formatDate(event.start_at)}</p>
                    <p><MapPin size={15} /> {event.venue?.name ?? "Venue to be announced"}{event.venue?.location ? ` · ${event.venue.location}` : ""}</p>
                    <div>
                      <span><Users size={15} /> {event.capacity} places</span>
                      {hasActiveRegistration ? (
                        <Link href="/dashboard" aria-label="View your registration">{registrationLabel(registration)}</Link>
                      ) : (
                        <button disabled={!isOpen || busyEvent === event.id} onClick={() => void register(event)}>
                          {busyEvent === event.id ? "Submitting…" : !isOpen ? "Registration closed" : "Register"}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
