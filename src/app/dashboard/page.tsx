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
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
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
type AdminUser = Pick<Profile, "id" | "name" | "role" | "active">;
type LookupItem = { id: string; name: string };
type ManagedEvent = { id: string; title: string; status: string; start_at: string };
type StudentRegistration = {
  id: string;
  event_id: string;
  status: string;
  waitlist_position: number | null;
  registered_at: string;
  event: {
    title: string;
    start_at: string;
    end_at: string;
    status: string;
    banner_url: string | null;
    venue: { name: string; location: string } | null;
  } | null;
  ticket: { id: string; qr_code: string; valid: boolean } | null;
  attended: boolean;
  certificateNumber: string | null;
  feedback: { rating: number; comment: string | null } | null;
};
type StudentNotification = { id: string; title: string; body: string; read: boolean; created_at: string };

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
    { label: "Certificates", href: "#my-activity", icon: ShieldCheck },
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
    { label: "Create event", href: "#event-creation", icon: Plus },
    { label: "Users", href: "#user-management", icon: Users },
    { label: "Notifications", href: "#notifications", icon: Bell },
  ],
};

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

export default function DashboardPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [organizerRequests, setOrganizerRequests] = useState<UserRequest[]>([]);
  const [pendingEvents, setPendingEvents] = useState<ManagedEvent[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminCategories, setAdminCategories] = useState<LookupItem[]>([]);
  const [adminVenues, setAdminVenues] = useState<LookupItem[]>([]);
  const [myEvents, setMyEvents] = useState<ManagedEvent[]>([]);
  const [studentRegistrations, setStudentRegistrations] = useState<StudentRegistration[]>([]);
  const [notifications, setNotifications] = useState<StudentNotification[]>([]);
  const [pageError, setPageError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [profileName, setProfileName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [eventFormOpen, setEventFormOpen] = useState(false);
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
      setCurrentTime(Date.now());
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
    setProfileName(currentProfile.name);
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
              supabase.from("events").select("id", { count: "exact", head: true }).in("status", ["approved", "upcoming"]).gte("start_at", new Date().toISOString()),
              supabase.from("registrations").select("id", { count: "exact", head: true }).eq("student_id", userId).in("status", ["confirmed", "pending", "waitlisted"]),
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
      const [requests, events, users, userNotifications, categories, venues] = await Promise.all([
        supabase
          .from("profiles")
          .select("id,name,role,active,organizer_requested")
          .eq("organizer_requested", true)
          .limit(8),
        supabase
          .from("events")
          .select("id,title,status,start_at")
          .eq("status", "pending_approval")
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("profiles")
          .select("id,name,role,active")
          .order("created_at", { ascending: false })
          .limit(30),
        supabase
          .from("notifications")
          .select("id,title,body,read,created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(8),
        supabase.from("categories").select("id,name").order("name"),
        supabase.from("venues").select("id,name").order("name"),
      ]);
      if (requests.error || events.error || users.error || userNotifications.error || categories.error || venues.error) {
        setPageError(`Could not load admin workspace: ${requests.error?.message ?? events.error?.message ?? users.error?.message ?? userNotifications.error?.message ?? categories.error?.message ?? venues.error?.message}`);
      } else {
        setOrganizerRequests((requests.data ?? []) as UserRequest[]);
        setPendingEvents((events.data ?? []) as ManagedEvent[]);
        setAdminUsers((users.data ?? []) as AdminUser[]);
        setNotifications((userNotifications.data ?? []) as StudentNotification[]);
        setAdminCategories((categories.data ?? []) as LookupItem[]);
        setAdminVenues((venues.data ?? []) as LookupItem[]);
      }
    }

    if (currentProfile.role === "organizer") {
      const [events, userNotifications] = await Promise.all([
        supabase
          .from("events")
          .select("id,title,status,start_at")
          .eq("organizer_id", userId)
          .order("created_at", { ascending: false })
          .limit(8),
        supabase
          .from("notifications")
          .select("id,title,body,read,created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(8),
      ]);
      if (events.error || userNotifications.error) {
        setPageError(`Could not load organizer workspace: ${events.error?.message ?? userNotifications.error?.message}`);
      } else {
        setMyEvents((events.data ?? []) as ManagedEvent[]);
        setNotifications((userNotifications.data ?? []) as StudentNotification[]);
      }
    }

    if (currentProfile.role === "student") {
      const [registrationResult, notificationResult] = await Promise.all([
        supabase
          .from("registrations")
          .select("id,event_id,status,waitlist_position,registered_at")
          .eq("student_id", userId)
          .order("registered_at", { ascending: false }),
        supabase
          .from("notifications")
          .select("id,title,body,read,created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(6),
      ]);
      if (registrationResult.error || notificationResult.error) {
        setPageError(`Could not load student activity: ${registrationResult.error?.message ?? notificationResult.error?.message}`);
      } else {
        const registrations = registrationResult.data ?? [];
        setNotifications((notificationResult.data ?? []) as StudentNotification[]);
        if (registrations.length === 0) {
          setStudentRegistrations([]);
        } else {
          const registrationIds = registrations.map((registration) => registration.id);
          const eventIds = [...new Set(registrations.map((registration) => registration.event_id))];
          const [eventResult, ticketResult, attendanceResult, feedbackResult] = await Promise.all([
            supabase
              .from("events")
              .select("id,title,start_at,end_at,status,banner_url,venue:venues(name,location)")
              .in("id", eventIds),
            supabase
              .from("tickets")
              .select("id,registration_id,qr_code,valid")
              .in("registration_id", registrationIds),
            supabase
              .from("attendance")
              .select("id,event_id")
              .eq("student_id", userId)
              .in("event_id", eventIds),
            supabase
              .from("feedback")
              .select("event_id,rating,comment")
              .eq("student_id", userId)
              .in("event_id", eventIds),
          ]);
          const failed = [eventResult, ticketResult, attendanceResult, feedbackResult].find((result) => result.error);
          if (failed?.error) {
            setPageError(`Could not load registration details: ${failed.error.message}`);
          } else {
            const attendance = attendanceResult.data ?? [];
            const attendanceIds = attendance.map((item) => item.id);
            const certificateResult = attendanceIds.length
              ? await supabase.from("certificates").select("attendance_id,certificate_number").in("attendance_id", attendanceIds)
              : { data: [], error: null };
            if (certificateResult.error) {
              setPageError(`Could not load certificates: ${certificateResult.error.message}`);
            } else {
              const eventRows = (eventResult.data ?? []).map((event) => ({
                ...event,
                venue: oneRelation(event.venue),
              }));
              const eventById = new Map(eventRows.map((event) => [event.id, event]));
              const ticketByRegistration = new Map((ticketResult.data ?? []).map((ticket) => [ticket.registration_id, ticket]));
              const attendedEventIds = new Set(attendance.map((item) => item.event_id));
              const attendanceIdByEvent = new Map(attendance.map((item) => [item.event_id, item.id]));
              const certificateByAttendance = new Map((certificateResult.data ?? []).map((item) => [item.attendance_id, item.certificate_number]));
              const feedbackByEvent = new Map((feedbackResult.data ?? []).map((item) => [item.event_id, item]));
              setStudentRegistrations(registrations.map((registration) => ({
                ...registration,
                event: eventById.get(registration.event_id) ?? null,
                ticket: ticketByRegistration.get(registration.id) ?? null,
                attended: attendedEventIds.has(registration.event_id),
                certificateNumber: certificateByAttendance.get(attendanceIdByEvent.get(registration.event_id) ?? "") ?? null,
                feedback: feedbackByEvent.get(registration.event_id) ?? null,
              })) as StudentRegistration[]);
            }
          }
        }
      }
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
      if (profile) await loadWorkspace(profile.id);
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
      if (profile) await loadWorkspace(profile.id);
    }
    setBusyId("");
  }

  async function createAdminEvent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!profile || profile.role !== "administrator") return;
    const formData = new FormData(e.currentTarget);
    const startAt = new Date(String(formData.get("start_at")));
    const endAt = new Date(String(formData.get("end_at")));
    const deadline = new Date(String(formData.get("registration_deadline")));
    const capacity = Number(formData.get("capacity"));
    const eventTitle = String(formData.get("title")).trim();
    if (![startAt, endAt, deadline].every((date) => Number.isFinite(date.getTime()))) {
      setActionMessage("Enter valid event dates and times.");
      return;
    }
    if (!eventTitle || startAt.getTime() <= Date.now() || deadline.getTime() <= Date.now() || endAt <= startAt || deadline > startAt || !Number.isInteger(capacity) || capacity < 1) {
      setActionMessage("Enter a title, future registration deadline and start time, an end time after the start, a deadline no later than the start, and a whole-number capacity of at least one.");
      return;
    }

    setBusyId("create-event");
    setActionMessage("");
    const { error } = await createClient().from("events").insert({
      title: eventTitle,
      description: String(formData.get("description")).trim(),
      start_at: startAt.toISOString(),
      end_at: endAt.toISOString(),
      registration_deadline: deadline.toISOString(),
      capacity,
      category_id: String(formData.get("category_id") || "") || null,
      venue_id: String(formData.get("venue_id") || "") || null,
      registration_type: "automatic",
      organizer_id: profile.id,
      status: "approved",
    });
    if (error) {
      setActionMessage(`Could not create event: ${error.message}`);
    } else {
      setActionMessage("Event created and published. Students can now find it on the events page.");
      setEventFormOpen(false);
      await loadWorkspace(profile.id);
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

  async function cancelRegistration(registration: StudentRegistration) {
    setBusyId(registration.id);
    setActionMessage("");
    const { error } = await createClient().rpc("cancel_event_registration", {
      p_registration_id: registration.id,
    });
    if (error) {
      setActionMessage(`Could not cancel registration: ${error.message}`);
    } else {
      setActionMessage("Registration cancelled. Any available place has been offered to the next student in the waiting list.");
      if (profile) await loadWorkspace(profile.id);
    }
    setBusyId("");
  }

  async function submitFeedback(eventId: string, form: HTMLFormElement) {
    if (!profile) return;
    const formData = new FormData(form);
    setBusyId(eventId);
    setActionMessage("");
    const { error } = await createClient().from("feedback").upsert({
      event_id: eventId,
      student_id: profile.id,
      rating: Number(formData.get("rating")),
      comment: String(formData.get("comment") ?? "").trim() || null,
    }, { onConflict: "event_id,student_id" });
    if (error) {
      setActionMessage(`Could not save your feedback: ${error.message}`);
    } else {
      setActionMessage("Thanks — your feedback has been saved.");
      await loadWorkspace(profile.id);
    }
    setBusyId("");
  }

  async function markNotificationRead(notification: StudentNotification) {
    const { error } = await createClient()
      .from("notifications")
      .update({ read: true })
      .eq("id", notification.id);
    if (error) {
      setActionMessage(`Could not update notification: ${error.message}`);
    } else {
      setNotifications((current) => current.map((item) =>
        item.id === notification.id ? { ...item, read: true } : item,
      ));
      setMetrics((current) => current.map((metric) =>
        metric.label === "Unread updates" ? { ...metric, value: Math.max(0, metric.value - 1) } : metric,
      ));
    }
  }

  async function setUserActive(user: AdminUser) {
    if (user.id === profile?.id) {
      setActionMessage("You can’t deactivate the administrator account you’re currently using.");
      return;
    }
    setBusyId(user.id);
    setActionMessage("");
    const { error } = await createClient()
      .from("profiles")
      .update({ active: !user.active })
      .eq("id", user.id);
    if (error) {
      setActionMessage(`Could not update account: ${error.message}`);
    } else {
      setAdminUsers((current) => current.map((item) =>
        item.id === user.id ? { ...item, active: !user.active } : item,
      ));
      setActionMessage(`${user.name || "User"}’s account is now ${user.active ? "deactivated" : "active"}.`);
    }
    setBusyId("");
  }

  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!profile) return;
    const name = profileName.trim();
    if (!name) {
      setActionMessage("Please enter a name.");
      return;
    }
    setSavingProfile(true);
    setActionMessage("");
    const { error } = await createClient()
      .from("profiles")
      .update({ name })
      .eq("id", profile.id);
    if (error) {
      setActionMessage(`Could not save your profile: ${error.message}`);
    } else {
      setProfile({ ...profile, name });
      setAdminUsers((current) => current.map((user) => user.id === profile.id ? { ...user, name } : user));
      setActionMessage("Profile updated.");
    }
    setSavingProfile(false);
  }

  async function downloadTicket(registration: StudentRegistration) {
    if (!registration.event || !registration.ticket?.valid) return;
    setBusyId(registration.id);
    try {
      const qrImage = await QRCode.toDataURL(registration.ticket.qr_code, { width: 240, margin: 1 });
      const pdf = new jsPDF();
      pdf.setFontSize(20);
      pdf.text("UniVerse event ticket", 20, 24);
      pdf.setFontSize(15);
      pdf.text(registration.event.title, 20, 40, { maxWidth: 165 });
      pdf.setFontSize(11);
      pdf.text(`Date: ${formatDate(registration.event.start_at)}`, 20, 57);
      pdf.text(`Venue: ${registration.event.venue?.name ?? "To be announced"}`, 20, 65);
      pdf.text(`Ticket: ${registration.ticket.id}`, 20, 73);
      pdf.addImage(qrImage, "PNG", 20, 84, 55, 55);
      pdf.save(`universe-ticket-${registration.event_id}.pdf`);
    } catch (error) {
      setActionMessage(`Could not create ticket PDF: ${error instanceof Error ? error.message : "Unknown error"}`);
    } finally {
      setBusyId("");
    }
  }

  function downloadCertificate(registration: StudentRegistration) {
    if (!registration.event || !registration.certificateNumber) return;
    const pdf = new jsPDF();
    pdf.setFontSize(22);
    pdf.text("Certificate of Attendance", 105, 45, { align: "center" });
    pdf.setFontSize(14);
    pdf.text("This certifies that", 105, 68, { align: "center" });
    pdf.setFontSize(18);
    pdf.text(greetingName, 105, 83, { align: "center" });
    pdf.setFontSize(13);
    pdf.text(`attended ${registration.event.title}`, 105, 101, { align: "center", maxWidth: 170 });
    pdf.text(`Certificate number: ${registration.certificateNumber}`, 105, 121, { align: "center" });
    pdf.save(`universe-certificate-${registration.certificateNumber}.pdf`);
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
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const matchesSearch = (...values: Array<string | null | undefined>) =>
    !normalizedSearch || values.some((value) => value?.toLocaleLowerCase().includes(normalizedSearch));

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
            <label><Search size={16} /><input placeholder="Search workspace" aria-label="Search workspace" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /></label>
            <Link href="#notifications" aria-label="Notifications"><Bell size={18} /></Link>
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
                {organizerRequests.filter((user) => matchesSearch(user.name, user.role)).length === 0 ? <p className="empty-state">{organizerRequests.length ? "No requests match your search." : "No organizer requests need review."}</p> : organizerRequests.filter((user) => matchesSearch(user.name, user.role)).map((user) => (
                  <div className="review-row" key={user.id}><span className="avatar small">{(user.name || "U").slice(0, 2).toUpperCase()}</span><div className="review-person"><strong>{user.name || "UniVerse user"}</strong><small>Student · Requested {user.active ? "organizer access" : "access while inactive"}</small></div><button className="icon-action approve" aria-label={`Approve ${user.name}`} disabled={busyId === user.id || !user.active} onClick={() => reviewOrganizerRequest(user, true)}><Check size={16} /></button><button className="icon-action reject" aria-label={`Decline ${user.name}`} disabled={busyId === user.id} onClick={() => reviewOrganizerRequest(user, false)}><X size={16} /></button></div>
                ))}
              </section>
              <section className="panel queue-panel" id="event-approvals">
                <div className="panel-head"><div><small>Content review</small><h3>Events awaiting approval</h3></div><span className="queue-count">{pendingEvents.length} pending</span></div>
                {pendingEvents.filter((event) => matchesSearch(event.title, event.status)).length === 0 ? <p className="empty-state">{pendingEvents.length ? "No events match your search." : "No event approvals are waiting."}</p> : pendingEvents.filter((event) => matchesSearch(event.title, event.status)).map((event) => (
                  <div className="review-row" key={event.id}><span className="review-icon"><CalendarDays size={18} /></span><div className="review-person"><strong>{event.title}</strong><small>Starts {formatDate(event.start_at)}</small></div><button className="icon-action approve" aria-label={`Approve ${event.title}`} disabled={busyId === event.id} onClick={() => reviewEvent(event, true)}><Check size={16} /></button><button className="icon-action reject" aria-label={`Reject ${event.title}`} disabled={busyId === event.id} onClick={() => reviewEvent(event, false)}><X size={16} /></button></div>
                ))}
              </section>
              <section className="panel queue-panel" id="user-management">
                <div className="panel-head"><div><small>Account management</small><h3>Users</h3></div><span className="queue-count">{adminUsers.length} recent</span></div>
                {adminUsers.filter((user) => matchesSearch(user.name, user.role, user.active ? "active" : "inactive")).length === 0 ? <p className="empty-state">No users match your search.</p> : adminUsers.filter((user) => matchesSearch(user.name, user.role, user.active ? "active" : "inactive")).map((user) => (
                  <div className="review-row" key={user.id}>
                    <span className="avatar small">{(user.name || "U").slice(0, 2).toUpperCase()}</span>
                    <div className="review-person"><strong>{user.name || "UniVerse user"}</strong><small>{user.role} · {user.active ? "Active" : "Deactivated"}</small></div>
                    <button className="text-action" disabled={busyId === user.id || user.id === profile.id} onClick={() => void setUserActive(user)}>{busyId === user.id ? "Saving…" : user.active ? "Deactivate" : "Reactivate"}</button>
                  </div>
                ))}
              </section>
              <section className="panel queue-panel" id="event-creation">
                <div className="panel-head"><div><small>Publishing</small><h3>Create an event</h3></div><button className="text-action" type="button" onClick={() => setEventFormOpen((open) => !open)}>{eventFormOpen ? "Close form" : "New event"}</button></div>
                {eventFormOpen && (
                  <form className="admin-event-form" onSubmit={createAdminEvent}>
                    <label>Event title<input name="title" maxLength={150} required /></label>
                    <label>Description<textarea name="description" rows={3} maxLength={5000} required /></label>
                    <label>Category<select name="category_id" defaultValue=""><option value="">Select category</option>{adminCategories.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
                    <label>Venue<select name="venue_id" defaultValue=""><option value="">Venue to be announced</option>{adminVenues.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
                    <label>Starts<input name="start_at" type="datetime-local" required /></label>
                    <label>Ends<input name="end_at" type="datetime-local" required /></label>
                    <label>Registration deadline<input name="registration_deadline" type="datetime-local" required /></label>
                    <label>Capacity<input name="capacity" type="number" min={1} step={1} required /></label>
                    <button className="button button-primary" disabled={busyId === "create-event"}>{busyId === "create-event" ? "Publishing…" : "Create and publish event"}</button>
                  </form>
                )}
              </section>
            </div>
          )}

          {(isAdmin || isOrganizer) && (
            <section className="panel role-table" id="notifications">
              <div className="panel-head"><div><small>Account updates</small><h3>Notifications</h3></div><span className="queue-count">{notifications.filter((notification) => !notification.read).length} unread</span></div>
              {notifications.filter((notification) => matchesSearch(notification.title, notification.body)).length === 0 ? <p className="empty-state">No notifications to display.</p> : notifications.filter((notification) => matchesSearch(notification.title, notification.body)).map((notification) => (
                <article className={notification.read ? "student-notification read" : "student-notification"} key={notification.id}>
                  <strong>{notification.title}</strong><p>{notification.body}</p>
                  {!notification.read && <button className="text-action" onClick={() => void markNotificationRead(notification)}>Mark as read</button>}
                </article>
              ))}
            </section>
          )}

          {isOrganizer && (
            <section className="panel role-table" id="my-events">
              <div className="panel-head"><div><small>Organizer workspace</small><h3>Events I manage</h3></div><Link className="button button-primary" href="/events"><Plus size={16} /> Create event</Link></div>
              {myEvents.filter((event) => matchesSearch(event.title, event.status)).length === 0 ? <p className="empty-state">{myEvents.length ? "No events match your search." : "You haven’t created any events yet. Start by drafting your first event."}</p> : <div className="responsive-table"><table><thead><tr><th>Event</th><th>Starts</th><th>Status</th><th>Action</th></tr></thead><tbody>{myEvents.filter((event) => matchesSearch(event.title, event.status)).map((event) => <tr key={event.id}><td>{event.title}</td><td>{formatDate(event.start_at)}</td><td><span className={`status status-${event.status}`}>{event.status.replaceAll("_", " ")}</span></td><td>{event.status === "draft" || event.status === "rejected" ? <button className="text-action" disabled={busyId === event.id} onClick={() => submitEvent(event)}>Submit for approval</button> : "—"}</td></tr>)}</tbody></table></div>}
            </section>
          )}

          {profile.role === "student" && (
            <>
              <section className="panel role-table student-registrations" id="my-activity">
                <div className="panel-head"><div><small>Student workspace</small><h3>My registrations</h3></div><Link className="button button-primary" href="/events">Discover events <ArrowUpRight size={15} /></Link></div>
                {studentRegistrations.filter((registration) => matchesSearch(registration.event?.title, registration.status)).length === 0 ? <p className="empty-state">{studentRegistrations.length ? "No registrations match your search." : "You haven’t registered for an event yet. Browse upcoming events to get started."}</p> : (
                  <div className="student-registration-list">
                    {studentRegistrations.filter((registration) => matchesSearch(registration.event?.title, registration.status)).map((registration) => {
                      const event = registration.event;
                      const isActive = ["confirmed", "pending", "waitlisted"].includes(registration.status);
                      const canCancel = isActive && Boolean(event && Date.parse(event.start_at) > currentTime);
                      return (
                        <article className="student-registration" key={registration.id}>
                          <div className="student-registration-main">
                            <h4>{event?.title ?? "Event details unavailable"}</h4>
                            <p>{event ? `${formatDate(event.start_at)} · ${event.venue?.name ?? "Venue to be announced"}` : "This event may have been removed."}</p>
                          </div>
                          <span className={`status status-${registration.status}`}>{registration.status === "waitlisted" && registration.waitlist_position ? `Wait-list #${registration.waitlist_position}` : registration.status.replaceAll("_", " ")}</span>
                          <div className="student-registration-actions">
                            {registration.ticket?.valid && registration.status === "confirmed" && <button className="text-action" disabled={busyId === registration.id} onClick={() => void downloadTicket(registration)}>{busyId === registration.id ? "Preparing…" : "Download ticket"}</button>}
                            {registration.certificateNumber && <><button className="text-action" onClick={() => downloadCertificate(registration)}>Download certificate</button><Link className="text-action" href="/certificates/verify">Verify certificate</Link></>}
                            {canCancel && <button className="text-action cancel-action" disabled={busyId === registration.id} onClick={() => void cancelRegistration(registration)}>{busyId === registration.id ? "Cancelling…" : "Cancel"}</button>}
                          </div>
                          {registration.attended && event?.status === "completed" && (
                            registration.feedback
                              ? <p className="student-feedback-saved">Your feedback: {registration.feedback.rating}/5{registration.feedback.comment ? ` · ${registration.feedback.comment}` : ""}</p>
                              : <form className="student-feedback-form" onSubmit={(e) => { e.preventDefault(); void submitFeedback(registration.event_id, e.currentTarget); }}>
                                  <label>Rate this event<select name="rating" defaultValue="5"><option value="5">5 · Excellent</option><option value="4">4 · Very good</option><option value="3">3 · Good</option><option value="2">2 · Fair</option><option value="1">1 · Poor</option></select></label>
                                  <label>Comment<input name="comment" maxLength={1000} placeholder="Share a quick comment (optional)" /></label>
                                  <button className="text-action" disabled={busyId === registration.event_id}>{busyId === registration.event_id ? "Saving…" : "Submit feedback"}</button>
                                </form>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
              <div className="role-panels student-panels">
                <section className="panel queue-panel student-callout">
                  <span className="callout-icon"><Bell size={21} /></span>
                  <div className="student-notifications" id="notifications">
                    <small>Updates</small><h3>Notifications</h3>
                    {notifications.filter((notification) => matchesSearch(notification.title, notification.body)).length === 0 ? <p className="empty-state">{notifications.length ? "No notifications match your search." : "You’re all caught up."}</p> : notifications.filter((notification) => matchesSearch(notification.title, notification.body)).map((notification) => (
                      <article className={notification.read ? "student-notification read" : "student-notification"} key={notification.id}>
                        <strong>{notification.title}</strong><p>{notification.body}</p>
                        {!notification.read && <button className="text-action" onClick={() => void markNotificationRead(notification)}>Mark as read</button>}
                      </article>
                    ))}
                  </div>
                </section>
                <section className="panel student-callout">
                  <span className="callout-icon teal-callout"><Users size={21} /></span>
                  <div><small>Lead a community</small><h3>Become an event organizer</h3><p>Request organizer access to propose and manage events for your student community.</p><button className="text-action" disabled={profile.organizer_requested || busyId === profile.id} onClick={requestOrganizerAccess}>{profile.organizer_requested ? "Request pending review" : busyId === profile.id ? "Sending request…" : "Request organizer access"}</button></div>
                </section>
              </div>
            </>
          )}

          {isOrganizer && <section className="panel organizer-note" id="organizer-activity"><ClipboardCheck size={20} /><div><strong>Registration and check-in tools</strong><p>Event-specific attendee, ticket validation, and attendance controls will appear here as your events are added.</p></div></section>}
          <section className="panel profile-settings" id="account">
            <div className="panel-head"><div><small>Account</small><h3>Profile settings</h3></div></div>
            <form onSubmit={saveProfile}>
              <label htmlFor="profile-name">Display name</label>
              <input id="profile-name" value={profileName} maxLength={100} onChange={(event) => setProfileName(event.target.value)} required />
              <span className="profile-email">Signed in as {greetingName} · {profile.role}</span>
              <button className="button button-primary" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save profile"}</button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}
