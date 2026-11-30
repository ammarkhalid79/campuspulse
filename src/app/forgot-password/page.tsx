"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    const formData = new FormData(e.currentTarget);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(
        String(formData.get("email")),
        { redirectTo: `${window.location.origin}/reset-password` },
      );
      setMessage(
        error
          ? error.message
          : "If an account exists for that address, a password reset email has been sent.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to request a reset email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-brand"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link><div><GraduationCap size={42}/><h1>Account recovery</h1><p>We’ll help you get back to your campus community.</p></div></section>
      <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
        <div><span className="eyebrow">Password help</span><h2>Reset password</h2><p>Enter your account email and we’ll send a reset link.</p></div>
        <label>Email address<input type="email" name="email" placeholder="student@university.edu" required /></label>
        {message && <p className="form-message" role="status">{message}</p>}
        <button className="button button-primary auth-submit" disabled={loading} type="submit">{loading?"Sending...":"Send reset link"} <ArrowRight size={17}/></button>
        <p className="auth-switch"><Link href="/login">Back to login</Link></p>
      </form></section>
    </main>
  );
}
