"use client";

export function LogoutButton() {
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }
  return (
    <button className="btn-ghost" type="button" onClick={logout}>
      Sign out
    </button>
  );
}
