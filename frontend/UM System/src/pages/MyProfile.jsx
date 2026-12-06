import { useEffect, useState } from "react";
import { KeyRound, Lock, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

export default function MyProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (user?.role === "Student") {
      api
        .get("/students")
        .then(({ data }) => {
          if (!active) return;
          const rows = Array.isArray(data) ? data : [];
          const own =
            rows.find((x) => String(x.user_id) === String(user?.id)) ||
            rows.find((x) => String(x.email || "").toLowerCase() === String(user?.email || "").toLowerCase()) ||
            rows[0] ||
            null;
          setProfile(own);
        })
        .catch(() => {})
        .finally(() => active && setLoading(false));
    } else if (user?.role === "Faculty") {
      api
        .get("/faculty")
        .then(({ data }) => {
          if (!active) return;
          const rows = Array.isArray(data) ? data : [];
          const own =
            rows.find((x) => String(x.user_id) === String(user?.id)) ||
            rows.find((x) => String(x.email || "").toLowerCase() === String(user?.email || "").toLowerCase()) ||
            rows[0] ||
            null;
          setProfile(own);
        })
        .catch(() => {})
        .finally(() => active && setLoading(false));
    } else {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [user?.id, user?.email, user?.role]);

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!form.currentPassword || !form.newPassword || !form.confirmPassword) {
      setError("Please fill in all password fields.");
      return;
    }
    if (form.newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.put("/auth/change-password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setSuccess(data?.message || "Password updated successfully.");
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-[var(--color-text-main)]">
          My Profile & Security
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          View your university account details and update your login password.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {/* ACCOUNT & ROLE DETAILS */}
        <Card className="border-[var(--color-border)] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" />
              Account Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3.5">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={user?.name}
                  className="h-16 w-16 rounded-full border border-[var(--color-border)] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--color-bg-main)] text-[var(--color-primary)] border border-[var(--color-border)]">
                  <UserRound className="h-8 w-8" />
                </div>
              )}

              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-[var(--color-text-main)]">
                  {profile?.name || user?.name}
                </h2>
                <p className="flex items-center gap-1.5 truncate text-xs text-[var(--color-text-muted)]">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  {profile?.email || user?.email}
                </p>
                <Badge className="mt-1.5 bg-[var(--color-primary)] text-white">
                  {user?.role}
                </Badge>
              </div>
            </div>

            {loading ? (
              <div className="h-24 animate-pulse rounded-lg bg-[var(--color-border)]" />
            ) : profile ? (
              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3.5 text-xs">
                <div>
                  <dt className="text-[var(--color-text-muted)]">University ID</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[var(--color-primary)]">
                    {profile.roll_number || profile.employee_id || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--color-text-muted)]">Department</dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                    {profile.dept_code || profile.dept_name || "—"}
                  </dd>
                </div>

                {user?.role === "Student" ? (
                  <>
                    <div>
                      <dt className="text-[var(--color-text-muted)]">Semester & Section</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                        Sem {profile.semester || "1"} · Sec {profile.section || "A"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-text-muted)]">CGPA / Status</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                        {Number(profile.cgpa || 0).toFixed(2)} · {profile.academic_status || "Promoted"}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt className="text-[var(--color-text-muted)]">Designation</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                        {profile.designation || "Faculty"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-text-muted)]">Qualification</dt>
                      <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                        {profile.qualification || "—"}
                      </dd>
                    </div>
                  </>
                )}

                <div>
                  <dt className="text-[var(--color-text-muted)]">CNIC</dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                    {profile.cnic || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--color-text-muted)]">Phone</dt>
                  <dd className="mt-0.5 font-medium text-[var(--color-text-main)]">
                    {profile.phone || "—"}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3.5 text-xs text-[var(--color-text-muted)]">
                Logged in as <strong>Sindh Madressatul Islam University</strong> System Administrator.
              </div>
            )}
          </CardContent>
        </Card>

        {/* CHANGE PASSWORD FORM */}
        <Card className="border-[var(--color-border)] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-[var(--color-primary)]" />
              Change Password
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  {error}
                </p>
              )}
              {success && (
                <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
                  {success}
                </p>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={form.currentPassword}
                  onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                  placeholder="Enter current password"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  placeholder="Minimum 6 characters"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  placeholder="Re-enter new password"
                />
              </div>

              <Button
                type="submit"
                disabled={saving}
                className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
              >
                <Lock className="mr-2 h-4 w-4" />
                {saving ? "Updating Password..." : "Update Password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}