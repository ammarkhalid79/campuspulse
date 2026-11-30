"use client";

import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";

export default function RegisterPage() {
  return (
    <main className="auth-page">
      <section className="auth-brand"><Link className="brand" href="/"><span className="brand-mark"><span /></span><span>UniVerse</span></Link><div><GraduationCap size={42}/><h1>Join your campus</h1><p>Create a student account and start discovering university experiences.</p></div></section>
      <section className="auth-panel"><form className="auth-form">
        <div><span className="eyebrow">Student registration</span><h2>Create account</h2></div>
        <label>Full name<input name="name" placeholder="Your full name" required /></label>
        <label>University email<input type="email" name="email" placeholder="student@university.edu" required /></label>
        <label>Password<input type="password" name="password" placeholder="At least 8 characters" required minLength={8}/></label>
        <label className="check"><input type="checkbox" required/> I agree to the university terms and privacy policy</label>
        <button className="button button-primary auth-submit" type="submit">Create account <ArrowRight size={17}/></button>
        <p className="auth-switch">Already have an account? <Link href="/login">Log in</Link></p>
      </form></section>
    </main>
  );
}
