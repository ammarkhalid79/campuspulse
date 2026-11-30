"use client";

import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Role = "student" | "organizer" | "administrator";
type Profile = {
  id: string;
  name: string;
  role: Role;
  active: boolean;
  organizer_requested: boolean;
};
type Metric = { label: string; value: number; icon: typeof Users; tint: string };
type UserRequest = Pick<Profile, "id" | "name" | "role" | "active" | "organizer_requested">;
type ManagedEvent = { id: string; title: string; status: string; start_at: string };

const roleTitles: Record<Role, string> = {
  student: "Student workspace",
  organizer: "Organizer workspace",
  administrator: "Administration",
};

const roleNavigation: Record<Role, Array<{ label: string; href: string; icon: typeof Users }>> = {
  student: [
    { label: "My overview", href: "#overview", icon: LayoutDashboard },
    { label: "Discover events", href: "/events", icon: Search },
    { label: "My registrations", href: "#my-activity", icon: Ticket },
    { label: "Certificates", href: "/certificates/verify", icon: ShieldCheck },
  ],
  organizer: [
    { label: "Organizer overview", href: "#overview", icon: LayoutDashboard },
    { label: "My events", href: "#my-events", icon: CalendarDays },
    { label: "Registrations", href: "#organizer-activity", icon: Ticket },
    { label: "Check-in", href: "#organizer-activity", icon: ClipboardCheck },
  ],
  administrator: [
    { label: "Admin overview", href: "#overview", icon: LayoutDashboard },
    { label: "Organizer requests", href: "#organizer-requests", icon: Users },
    { label: "Event approvals", href: "#event-approvals", icon: CalendarDays },
    { label: "Notifications", href: "#account", icon: Bell },
  ],
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function DashboardPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [organizerRequests, setOrganizerRequests] = useState<UserRequest[]>([]);
  const [pendingEvents, setPendingEvents] = useState<ManagedEvent[]>([]);
  const [myEvents, setMyEvents] = useState<ManagedEvent[]>([]);
  const [pageError, setPageError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();

  const loadWorkspace = useCallback(async (userId: string) => {
    const supabase = createClient();
    const { data: row, error: profileError } = await supabase
      .from("profiles")
      .select("id,name,role,active,organizer_requested")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      setPageError(`Could not load your profile: ${profileError.message}`);
      setLoading(false);
      return;
    }
    if (!row) {
      setPageError("Your profile is not set up yet. Ask an administrator to finish the database setup.");
      setLoading(false);
      return;
    }

    const currentProfile = row as Profile;
    setProfile(currentProfile);
    if (!currentProfile.active) {
      setPageError("This account is currently deactivated. Contact a UniVerse administrator.");
      setLoading(false);
      return;
    }

    const queries =
      currentProfile.role === "administrator"
        ? [
            supabase.from("profiles").select("id", { count: "exact", head: true }),
            supabase.from("events").select("id", { count: "exact", head: true }),
            supabase.from("events").select("id", { count: "exact", head: true }).eq("status", "pending_approval"),
            supabase.from("registrations").select("id", { count: "exact", head: true }),
          ]
        : currentProfile.role === "organizer"
          ? [
              supabase.from("events").select("id", { count: "exact", head: true }).eq("organizer_id", userId),
              supabase.from("events").select("id", { count: "exact", head: true }).eq("organizer_id", userId).eq("status", "pending_approval"),
              supabase.from("registrations").select("id", { count: "exact", head: true }),
              supabase.from("attendance").select("id", { count: "exact", head: true }),
            ]
          : [
              supabase.from("events").select("id", { count: "exact", head: true }).in("status", ["approved", "upcoming"]),
              supabase.from("registrations").select("id", { count: "exact", head: true }).eq("student_id", userId),
              supabase.from("certificates").select("id", { count: "exact", head: true }),
              supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("read", false),
            ];
    const results = await Promise.all(queries);
    const failedResult = results.find((result) => result.error);
    if (failedResult?.error) {
      setPageError(`Could not load dashboard data: ${failedResult.error.message}`);
    } else if (currentProfile.role === "administrator") {
      setMetrics([
        { label: "Platform users", value: results[0].count ?? 0, icon: Users, tint: "indigo" },
        { label: "All events", value: results[1].count ?? 0, icon: CalendarDays, tint: "teal" },
        { label: "Awaiting review", value: results[2].count ?? 0, icon: ClipboardCheck, tint: "amber" },
        { label: "Registrations", value: results[3].count ?? 0, icon: Ticket, tint: "pink" },
      ]);
    } else if (currentProfile.role === "organizer") {
      setMetrics([
        { label: "My events", value: results[0].count ?? 0, icon: CalendarDays, tint: "indigo" },
        { label: "Awaiting approval", value: results[1].count ?? 0, icon: ClipboardCheck, tint: "amber" },
        { label: "Registrations", value: results[2].count ?? 0, icon: Ticket, tint: "teal" },
        { label: "Checked in", value: results[3].count ?? 0, icon: Check, tint: "pink" },
      ]);
    } else {
      setMetrics([
        { label: "Events to explore", value: results[0].count ?? 0, icon: CalendarDays, tint: "indigo" },
        { label: "My registrations", value: results[1].count ?? 0, icon: Ticket, tint: "teal" },
        { label: "Certificates", value: results[2].count ?? 0, icon: ShieldCheck, tint: "pink" },
        { label: "Unread updates", value: results[3].count ?? 0, icon: Bell, tint: "amber" },
      ]);
    }

    if (currentProfile.role === "administrator") {
      const [requests, events] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,name,role,active,organizer_requested")
          .eq("organizer_requested", true)
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("events")
          .select("id,title,status,start_at")
          .eq("status", "pending_approval")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);
      if (requests.error || events.error) {
        setPageError(`Could not load admin queues: ${requests.error?.message ?? events.error?.message}`);
      } else {
        setOrganizerRequests((requests.data ?? []) as UserRequest[]);
        setPendingEvents((events.data ?? []) as ManagedEvent[]);
      }
    }

    if (currentProfile.role === "organizer") {
      const { data, error } = await supabase
        .from("events")
        .select("id,title,status,start_at")
        .eq("organizer_id", userId)
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) setPageError(`Could not load your events: ${error.message}`);
      else setMyEvents((data ?? []) as ManagedEvent[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.user) {
        router.replace("/login");
        return;
      }
      void loadWorkspace(data.user.id);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/login");
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadWorkspace, router]);

  async function signOut() {
    const { error } = await createClient().auth.signOut();
    if (error) setActionMessage(`Could not sign out: ${error.message}`);
    else router.replace("/login");
  }

  async function requestOrganizerAccess() {
    if (!profile) return;
    setBusyId(profile.id);
    setActionMessage("");
    const { error } = await createClient()
      .from("profiles")
      .update({ organizer_requested: true })
      .eq("id", profile.id);
    if (error) setActionMessage(`Request could not be sent: ${error.message}`);
    else {
      setProfile({ ...profile, organizer_requested: true });
      setActionMessage("Organizer access request sent to the administrators.");
    }
    setBusyId("");
  }

  async function reviewOrganizerRequest(user: UserRequest, approve: boolean) {
    setBusyId(user.id);
    setActionMessage("");
    const { error } = await createClient()
      .from("profiles")
      .update({
        role: approve ? "organizer" : "student",
        organizer_requested: false,
      })
      .eq("id", user.id);
    if (error) setActionMessage(`Could not update account: ${error.message}`);
    else {
      setOrganizerRequests((current) => current.filter((entry) => entry.id !== user.id));
      setActionMessage(approve ? `${user.name || "User"} is now an organizer.` : "Organizer request declined.");
    }
    setBusyId("");
  }

  async function reviewEvent(event: ManagedEvent, approve: boolean) {
    setBusyId(event.id);
    setActionMessage("");
    const { error } = await createClient()
      .from("events")
      .update({ status: approve ? "approved" : "rejected" })
      .eq("id", event.id);
    if (error) setActionMessage(`Could not review event: ${error.message}`);
    else {
      setPendingEvents((current) => current.filter((entry) => entry.id !== event.id));
      setActionMessage(approve ? "Event approved." : "Event rejected.");
    }
    setBusyId("");
  }

  async function submitEvent(event: ManagedEvent) {
    setBusyId(event.id);
    setActionMessage("");
    const { error } = await createClient()
      .from("events")
      .update({ status: "pending_approval" })
      .eq("id", event.id)
      .eq("status", "draft");
    if (error) setActionMessage(`Could not submit event: ${error.message}`);
    else {
      setMyEvents((current) =>
        current.map((entry) => entry.id === event.id ? { ...entry, status: "pending_approval" } : entry),
      );
      setActionMessage("Event sent to administrators for approval.");
    }
    setBusyId("");
  }

  if (loading) {
    return <main className="auth-page"><section className="auth-panel">Loading your secure workspace…</section></main>;
  }
  if (!profile || pageError && !profile.active) {
    return <main className="auth-page"><section className="auth-panel"><p className="form-message" role="alert">{pageError || "Profile unavailable."}</p><Link className="button button-primary" href="/login">Return to login</Link></section></main>;
  }

  const isAdmin = profile.role === "administrator";
  const isOrganizer = profile.role === "organizer";
  const greetingName = profile.name.trim() || (isAdmin ? "Administrator" : isOrganizer ? "Organizer" : "Student");
  const title = roleTitles[profile.role];
  const nav = roleNavigation[profile.role];

  return (
    <main className={`dashboard dashboard-${profile.role}`}>
      <aside className={menuOpen ? "sidebar open" : "sidebar"}>
        <Link className="brand sidebar-brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link>
        <span className="workspace-role">{title}</span>
        <nav>
          <span className="nav-label">Workspace</span>
          {nav.map(({ label, href, icon: Icon }, index) => (
            <Link className={index === 0 ? "active" : ""} href={href} key={label} onClick={() => setMenuOpen(false)}>
              <Icon size={18} />{label}
            </Link>
          ))}
          <span className="nav-label">Account</span>
          <Link href="#account"><Settings size={18} />Profile settings</Link>
          <button className="sidebar-logout" onClick={signOut}><LogOut size={18} />Sign out</button>
        </nav>
      </aside>

      <section className="dash-main">
        <header className="dash-top">
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation"><Menu size={20} /></button>
          <div><span>{title} / Overview</span><h1>{isAdmin ? "Administration overview" : `Welcome, ${greetingName}`}</h1></div>
          <div className="dash-actions">
            <label><Search size={16} /><input placeholder="Search" aria-label="Search" /></label>
            <button aria-label="Notifications"><Bell size={18} /></button>
            <span className="avatar" title={profile.role}>{greetingName.slice(0, 2).toUpperCase()}</span>
          </div>
        </header>

        <div className="dash-content" id="overview">
          {pageError && <p className="dashboard-alert" role="alert">{pageError}</p>}
          {actionMessage && <p className="dashboard-alert success" role="status">{actionMessage}</p>}
          <div className="role-welcome">
            <div><span className="eyebrow">{isAdmin ? "Platform control center" : isOrganizer ? "Your event workspace" : "Your campus, at a glance"}</span><h2>{isAdmin ? "Everything happening at UniVerse" : isOrganizer ? "Plan, publish, and welcome your community" : "Make the most of campus life"}</h2><p>{isAdmin ? "Review access requests, keep events on track, and monitor platform activity." : isOrganizer ? "Manage the events you own and follow each one through approval." : "Discover activities, manage your registrations, and keep your campus calendar close."}</p></div>
            {profile.role === "student" && <Link className="button button-primary" href="/events">Explore events <ArrowUpRight size={16} /></Link>}
            {isOrganizer && <Link className="button button-primary" href="/events">Browse events <ArrowUpRight size={16} /></Link>}
            {isAdmin && <span className="role-chip admin-chip"><ShieldCheck size={15} />Administrator</span>}
          </div>

          <div className="metric-grid">
            {metrics.map(({ label, value, icon: Icon, tint }) => (
              <article className="metric" key={label}><span className={`metric-icon ${tint}`}><Icon size={20} /></span><div><small>{label}</small><strong>{value}</strong><em>Live database count</em></div></article>
            ))}
          </div>

          {isAdmin && (
            <div className="role-panels">
              <section className="panel queue-panel" id="organizer-requests">
                <div className="panel-head"><div><small>Access management</small><h3>Organizer requests</h3></div><span className="queue-count">{organizerRequests.length} pending</span></div>
                {organizerRequests.length === 0 ? <p className="empty-state">No organizer requests need review.</p> : organizerRequests.map((user) => (
                  <div className="review-row" key={user.id}><span className="avatar small">{(user.name || "U").slice(0, 2).toUpperCase()}</span><div className="review-person"><strong>{user.name || "UniVerse user"}</strong><small>Student · Requested {user.active ? "organizer access" : "access while inactive"}</small></div><button className="icon-action approve" aria-label={`Approve ${user.name}`} disabled={busyId === user.id || !user.active} onClick={() => reviewOrganizerRequest(user, true)}><Check size={16} /></button><button className="icon-action reject" aria-label={`Decline ${user.name}`} disabled={busyId === user.id} onClick={() => reviewOrganizerRequest(user, false)}><X size={16} /></button></div>
                ))}
              </section>
              <section className="panel queue-panel" id="event-approvals">
                <div className="panel-head"><div><small>Content review</small><h3>Events awaiting approval</h3></div><span className="queue-count">{pendingEvents.length} pending</span></div>
                {pendingEvents.length === 0 ? <p className="empty-state">No event approvals are waiting.</p> : pendingEvents.map((event) => (
                  <div className="review-row" key={event.id}><span className="review-icon"><CalendarDays size={18} /></span><div className="review-person"><strong>{event.title}</strong><small>Starts {formatDate(event.start_at)}</small></div><button className="icon-action approve" aria-label={`Approve ${event.title}`} disabled={busyId === event.id} onClick={() => reviewEvent(event, true)}><Check size={16} /></button><button className="icon-action reject" aria-label={`Reject ${event.title}`} disabled={busyId === event.id} onClick={() => reviewEvent(event, false)}><X size={16} /></button></div>
                ))}
              </section>
            </div>
          )}

          {isOrganizer && (
            <section className="panel role-table" id="my-events">
              <div className="panel-head"><div><small>Organizer workspace</small><h3>Events I manage</h3></div><Link className="button button-primary" href="/events"><Plus size={16} /> Create event</Link></div>
              {myEvents.length === 0 ? <p className="empty-state">You haven’t created any events yet. Start by drafting your first event.</p> : <div className="responsive-table"><table><thead><tr><th>Event</th><th>Starts</th><th>Status</th><th>Action</th></tr></thead><tbody>{myEvents.map((event) => <tr key={event.id}><td>{event.title}</td><td>{formatDate(event.start_at)}</td><td><span className={`status status-${event.status}`}>{event.status.replaceAll("_", " ")}</span></td><td>{event.status === "draft" || event.status === "rejected" ? <button className="text-action" disabled={busyId === event.id} onClick={() => submitEvent(event)}>Submit for approval</button> : "—"}</td></tr>)}</tbody></table></div>}
            </section>
          )}

          {profile.role === "student" && (
            <div className="role-panels student-panels">
              <section className="panel student-callout" id="my-activity"><span className="callout-icon"><Ticket size={21} /></span><div><small>Student tools</small><h3>Your event activity</h3><p>Your registrations, check-in tickets, and event updates are kept here as you join campus events.</p><Link href="/events">Find your next event <ArrowUpRight size={15} /></Link></div></section>
              <section className="panel student-callout"><span className="callout-icon teal-callout"><Users size={21} /></span><div><small>Lead a community</small><h3>Become an event organizer</h3><p>Request organizer access to propose and manage events for your student community.</p><button className="text-action" disabled={profile.organizer_requested || busyId === profile.id} onClick={requestOrganizerAccess}>{profile.organizer_requested ? "Request pending review" : busyId === profile.id ? "Sending request…" : "Request organizer access"}</button></div></section>
            </div>
          )}

          {isOrganizer && <section className="panel organizer-note" id="organizer-activity"><ClipboardCheck size={20} /><div><strong>Registration and check-in tools</strong><p>Event-specific attendee, ticket validation, and attendance controls will appear here as your events are added.</p></div></section>}
          <div id="account" className="account-footnote">Signed in as <strong>{greetingName}</strong> · {profile.role}</div>
        </div>
      </section>
    </main>
  );
}
