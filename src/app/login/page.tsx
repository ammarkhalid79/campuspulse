"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, GraduationCap, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    const formData = new FormData(e.currentTarget);
    try {
      const { error } = await createClient().auth.signInWithPassword({
        email: String(formData.get("email")),
        password: String(formData.get("password")),
      });
      if (error) {
        setMessage(error.message);
        return;
      }
      const redirect = new URLSearchParams(window.location.search).get("redirect");
      router.replace(redirect?.startsWith("/") && !redirect.startsWith("//") ? redirect : "/dashboard");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to log in.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-brand"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link><div><GraduationCap size={42}/><h1>Welcome back</h1><p>Sign in to manage events and stay connected with campus life.</p></div></section>
      <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
        <div><span className="eyebrow">University account</span><h2>Log in</h2></div>
        <label>Email address<input type="email" name="email" placeholder="student@university.edu" required /></label>
        <label>Password<div className="password-input"><LockKeyhole size={16}/><input type="password" name="password" placeholder="Enter your password" required /></div></label>
        <div className="form-row"><label className="check"><input type="checkbox"/> Remember me</label><Link href="/forgot-password">Forgot password?</Link></div>
        {message && <p className="form-message" role="alert">{message}</p>}
        <button className="button button-primary auth-submit" disabled={loading} type="submit">{loading?"Signing in...":"Log in"}<ArrowRight size={17}/></button>
        <p className="auth-switch">New to UniVerse? <Link href="/register">Create an account</Link></p>
      </form></section>
    </main>
  );
}
