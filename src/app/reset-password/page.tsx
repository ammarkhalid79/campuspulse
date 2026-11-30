"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    const formData = new FormData(e.currentTarget);
    try {
      const { error } = await createClient().auth.updateUser({
        password: String(formData.get("password")),
      });
      setMessage(
        error
          ? error.message
          : "Your password has been updated. You can now log in.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-brand"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link><div><GraduationCap size={42}/><h1>Choose a new password</h1></div></section>
      <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
        <div><span className="eyebrow">Account recovery</span><h2>Reset password</h2></div>
        <label>New password<input type="password" name="password" minLength={8} required /></label>
        {message && <p className="form-message" role="status">{message}</p>}
        <button className="button button-primary auth-submit" disabled={loading} type="submit">{loading?"Updating...":"Update password"} <ArrowRight size={17}/></button>
        <p className="auth-switch"><Link href="/login">Back to login</Link></p>
      </form></section>
    </main>
  );
}
