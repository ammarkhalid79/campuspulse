"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    const formData = new FormData(e.currentTarget);
    try {
      const { error } = await createClient().auth.signUp({
        email: String(formData.get("email")),
        password: String(formData.get("password")),
        options: {
          data: { name: String(formData.get("name")) },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });
      setMessage(
        error
          ? error.message
          : "Check your email to confirm your account, then log in.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-brand"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link><div><GraduationCap size={42}/><h1>Join your campus</h1><p>Create a student account and start discovering university experiences.</p></div></section>
      <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
        <div><span className="eyebrow">Student registration</span><h2>Create account</h2></div>
        <label>Full name<input name="name" placeholder="Your full name" required /></label>
        <label>University email<input type="email" name="email" placeholder="student@university.edu" required /></label>
        <label>Password<input type="password" name="password" placeholder="At least 8 characters" required minLength={8}/></label>
        <label className="check"><input type="checkbox" required/> I agree to the university terms and privacy policy</label>
        {message && <p className="form-message" role="status">{message}</p>}
        <button className="button button-primary auth-submit" disabled={loading} type="submit">{loading?"Creating account...":"Create account"} <ArrowRight size={17}/></button>
        <p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p>
      </form></section>
    </main>
  );
}
