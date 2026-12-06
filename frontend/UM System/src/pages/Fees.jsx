import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  Layers,
  Loader2,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import api from "../api/axiosInstance";
import { fetchDashboardData } from "../store/universitySlice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/SkeletonLoaders";
import DeleteConfirmPopover from "@/components/ui/DeleteConfirmPopover";
import StudentLink from "../components/links/StudentLink";
import UserAvatar from "../components/ui/UserAvatar";

const makeChallanNo = () =>
  `SMIU-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

const defaultDueDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
};

const emptyForm = {
  student_id: "",
  challan_no: "",
  semester: "",
  amount: "",
  due_date: "",
};

const selectClass =
  "h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm text-[var(--color-text-main)]";

const formatAmount = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) =>
  value
    ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString()
    : "—";

const statusVariant = (status) =>
  status === "Paid"
    ? "default"
    : status === "Overdue"
      ? "destructive"
      : "secondary";

export default function Fees() {
  const { user } = useAuth();
  const isAdmin = user?.role === "Admin";
  const isFaculty = user?.role === "Faculty";
  const dispatch = useDispatch();
  const {
    fees = [],
    students = [],
    departments = [],
    loading,
    error,
  } = useSelector((state) => state.university);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");

  // Single Custom Challan Modal + Auto-Suggest
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [payingId, setPayingId] = useState(null);
  const [message, setMessage] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [studentQuery, setStudentQuery] = useState("");
  const [pickedStudent, setPickedStudent] = useState(null);

  // Bulk Challan Modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkSummary, setBulkSummary] = useState(null);
  const [bulkForm, setBulkForm] = useState({
    department_id: "all",
    semester: "all",
    semester_label: "Fall-2026",
    base_amount: "",
    repeat_fee_per_course: "5000",
    due_date: defaultDueDate(),
  });

  // Student Online Checkout & Printable Challan
  const [checkoutFee, setCheckoutFee] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [mobile, setMobile] = useState("");
  const [receipt, setReceipt] = useState("");
  const [printChallan, setPrintChallan] = useState(null);

  useEffect(() => {
    dispatch(fetchDashboardData());
  }, [dispatch]);

  const profile = useMemo(
    () =>
      students.find(
        (s) =>
          s.roll_number === user?.roll_number ||
          s.email === user?.email ||
          String(s.user_id) === String(user?.id)
      ),
    [students, user]
  );

  // Ranked Auto-Suggest for Single Challan Generation
  const suggestedStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students.slice(0, 7);

    return students
      .map((s) => {
        const roll = String(s.roll_number || "").toLowerCase();
        const name = String(s.name || "").toLowerCase();
        const dept = String(s.dept_code || s.dept_name || "").toLowerCase();
        let score = 0;
        if (roll === q || name === q) score = 100;
        else if (roll.startsWith(q)) score = 85;
        else if (name.startsWith(q)) score = 75;
        else if (roll.includes(q)) score = 60;
        else if (name.includes(q)) score = 50;
        else if (dept.includes(q)) score = 30;
        return { student: s, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 7)
      .map((item) => item.student);
  }, [students, studentQuery]);

  const visibleFees = useMemo(() => {
    const roleFees = isAdmin
      ? fees
      : fees.filter(
          (f) =>
            String(f.student_id) === String(profile?.id) ||
            (profile?.roll_number && f.roll_number === profile.roll_number)
        );

    return roleFees.filter((f) => {
      if (statusFilter !== "ALL" && f.status !== statusFilter) return false;
      if (isAdmin && deptFilter !== "ALL") {
        const st = students.find((s) => Number(s.id) === Number(f.student_id));
        if (String(st?.department_id) !== String(deptFilter)) return false;
      }
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${f.challan_no} ${f.student_name || ""} ${f.roll_number || ""} ${f.semester} ${f.status} ${f.fee_type || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [fees, isAdmin, profile, query, statusFilter, deptFilter, students]);

  const totalPaid = useMemo(
    () =>
      visibleFees
        .filter((f) => f.status === "Paid")
        .reduce((sum, f) => sum + Number(f.amount || 0), 0),
    [visibleFees]
  );

  const pending = useMemo(
    () =>
      visibleFees
        .filter((f) => f.status === "Unpaid" || f.status === "Overdue")
        .reduce((sum, f) => sum + Number(f.amount || 0), 0),
    [visibleFees]
  );

  const unpaidCount = useMemo(
    () =>
      visibleFees.filter((f) => f.status === "Unpaid" || f.status === "Overdue")
        .length,
    [visibleFees]
  );

  const bulkTargets = students.filter(
    (student) =>
      (bulkForm.department_id === "all" ||
        String(student.department_id) === String(bulkForm.department_id)) &&
      (bulkForm.semester === "all" ||
        String(student.semester) === String(bulkForm.semester))
  );

  const bulkDroppedCount = bulkTargets.filter(
    (student) => student.academic_status === "Dropped"
  ).length;

  // Faculty should never access student fee records
  if (isFaculty) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg-card)] p-10 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-600" />
        <h2 className="mt-2 text-base font-bold text-[var(--color-text-main)]">
          Restricted Finance Module
        </h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          Student fee vouchers and challan records are managed exclusively by the SMIU Finance &amp; Accounts Office.
        </p>
      </div>
    );
  }

  function openSingleChallanModal() {
    setPickedStudent(null);
    setStudentQuery("");
    setMessage("");
    setForm({
      student_id: "",
      challan_no: makeChallanNo(),
      semester: "",
      amount: "",
      due_date: defaultDueDate(),
    });
    setOpen(true);
  }

  function selectStudentForChallan(st) {
    setPickedStudent(st);
    setForm((prev) => ({
      ...prev,
      student_id: String(st.id),
      semester: String(st.semester || "1"),
    }));
  }

  async function generateBulk(event) {
    event.preventDefault();
    setBulkSaving(true);
    setMessage("");
    setSuccessMsg("");
    try {
      const { data } = await api.post("/ops/fees/bulk-generate", {
        ...bulkForm,
        base_amount: Number(bulkForm.base_amount),
        repeat_fee_per_course: Number(bulkForm.repeat_fee_per_course),
      });
      setBulkSummary(data);
      setBulkOpen(false);
      dispatch(fetchDashboardData());
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not generate bulk challans."
      );
    } finally {
      setBulkSaving(false);
    }
  }

  async function generate(event) {
    event.preventDefault();
    if (!form.student_id) {
      setMessage("Please select a student first.");
      return;
    }
    setSaving(true);
    setMessage("");
    setSuccessMsg("");
    try {
      await api.post("/ops/fees", {
        ...form,
        student_id: Number(form.student_id),
        semester: Number(form.semester),
        amount: Number(form.amount),
      });
      setForm(emptyForm);
      setPickedStudent(null);
      setOpen(false);
      setSuccessMsg(
        `Challan ${form.challan_no} generated and published to student's portal.`
      );
      dispatch(fetchDashboardData());
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not generate challan."
      );
    } finally {
      setSaving(false);
    }
  }

  async function markPaid(id) {
    setPayingId(id);
    setMessage("");
    setSuccessMsg("");
    try {
      await api.put(`/ops/fees/${id}/pay`);
      setSuccessMsg(
        "Fee challan verified as Paid. Student course registration is now unlocked."
      );
      dispatch(fetchDashboardData());
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not update payment status."
      );
    } finally {
      setPayingId(null);
    }
  }

  async function deleteFee(id) {
    try {
      await api.delete(`/ops/fees/${id}`);
      dispatch(fetchDashboardData());
      return true;
    } catch (err) {
      throw new Error(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Could not delete challan."
      );
    }
  }

  async function checkout() {
    if (!checkoutFee) return;
    setPayingId(checkoutFee.id);
    setMessage("");
    setSuccessMsg("");
    try {
      const { data } = await api.post("/payments/initiate", {
        fee_id: checkoutFee.id,
      });
      if (data.checkout.mode === "live") {
        const formEl = document.createElement("form");
        formEl.method = "POST";
        formEl.action = data.checkout.endpoint;
        Object.entries(data.checkout.fields).forEach(([name, value]) => {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = name;
          input.value = value;
          formEl.appendChild(input);
        });
        document.body.appendChild(formEl);
        formEl.submit();
        return;
      }
      const completed = await api.post("/payments/confirm", {
        merchant_ref: data.merchant_ref,
        raw_response: { mobile_account: mobile || "sandbox" },
      });
      setReceipt(completed.data.transaction_ref);
      setCheckoutOpen(false);
      setSuccessMsg(
        "Fee payment completed! Your semester course registration is now unlocked."
      );
      dispatch(fetchDashboardData());
    } catch (err) {
      setMessage(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Payment could not be completed."
      );
    } finally {
      setPayingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-main)]">
            {isAdmin ? "Fees & Challan Management" : "My Fee Vouchers"}
          </h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            {isAdmin
              ? "Issue semester or custom fee vouchers, verify bank payments, and manage student financial holds."
              : "Download SMIU bank challans or pay online via JazzCash to unlock course registration."}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={openSingleChallanModal}
              className="w-full gap-1.5 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"
            >
              <Plus className="h-4 w-4" /> Generate Challan
            </Button>

            <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
              <DialogTrigger
                render={
                  <Button variant="outline" className="w-full sm:w-auto">
                    <Layers className="mr-2 h-4 w-4" />
                    Bulk Generate Challans
                  </Button>
                }
              />
              <DialogContent className="w-[95vw] sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>Bulk Generate Semester Challans</DialogTitle>
                  <DialogDescription>
                    Issue semester fee vouchers across a department or semester (automatically includes repeat backlog charges).
                  </DialogDescription>
                </DialogHeader>
                <form
                  id="bulk-fee-form"
                  onSubmit={generateBulk}
                  className="grid max-h-[65vh] grid-cols-1 gap-4 overflow-y-auto py-1 sm:grid-cols-2"
                >
                  <div className="space-y-2">
                    <Label>Department</Label>
                    <select
                      className={selectClass}
                      value={bulkForm.department_id}
                      onChange={(e) =>
                        setBulkForm({
                          ...bulkForm,
                          department_id: e.target.value,
                        })
                      }
                    >
                      <option value="all">All departments</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>Semester</Label>
                    <select
                      className={selectClass}
                      value={bulkForm.semester}
                      onChange={(e) =>
                        setBulkForm({ ...bulkForm, semester: e.target.value })
                      }
                    >
                      <option value="all">All semesters</option>
                      {Array.from({ length: 8 }, (_, i) => String(i + 1)).map(
                        (n) => (
                          <option key={n} value={n}>
                            Semester {n}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  {[
                    ["semester_label", "Semester Label", "text"],
                    ["base_amount", "Base Semester Fee (PKR)", "number"],
                    [
                      "repeat_fee_per_course",
                      "Repeat Fee per Failed Course (PKR)",
                      "number",
                    ],
                    ["due_date", "Due Date", "date"],
                  ].map(([key, label, type]) => (
                    <div key={key} className="space-y-2">
                      <Label>{label}</Label>
                      <Input
                        required
                        type={type}
                        min={type === "number" ? 0 : undefined}
                        step={type === "number" ? "0.01" : undefined}
                        value={bulkForm[key]}
                        onChange={(e) =>
                          setBulkForm({ ...bulkForm, [key]: e.target.value })
                        }
                      />
                    </div>
                  ))}
                  <div className="rounded-lg bg-[var(--color-bg-main)] p-3 text-sm sm:col-span-2">
                    Targeted students: <strong>{bulkTargets.length}</strong> ·
                    Dropped students excluded:{" "}
                    <strong>{bulkDroppedCount}</strong>
                  </div>
                  {message && (
                    <p
                      role="alert"
                      className="text-sm text-destructive sm:col-span-2"
                    >
                      {message}
                    </p>
                  )}
                </form>
                <DialogFooter>
                  <DialogClose
                    render={
                      <Button type="button" variant="outline">
                        Cancel
                      </Button>
                    }
                  />
                  <Button
                    form="bulk-fee-form"
                    type="submit"
                    disabled={bulkSaving || !bulkTargets.length}
                    className="bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
                  >
                    {bulkSaving ? "Generating..." : "Generate Challans"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      {/* KPI Summary Cards (Both Admin & Student) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {isAdmin ? "Collected Revenue" : "Total Paid"}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--color-primary)]">
                PKR {formatAmount(totalPaid)}
              </p>
            </div>
            <CheckCircle2 className="h-6 w-6 text-[var(--color-primary)]" />
          </CardContent>
        </Card>

        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {isAdmin ? "Pending Receivables" : "Pending Dues"}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--color-text-main)]">
                PKR {formatAmount(pending)}
              </p>
            </div>
            <CircleDollarSign className="h-6 w-6 text-amber-600" />
          </CardContent>
        </Card>

        <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Unpaid / Overdue Challans
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--color-text-main)]">
                {unpaidCount}
              </p>
            </div>
            <AlertCircle className="h-6 w-6 text-[var(--color-text-muted)]" />
          </CardContent>
        </Card>
      </div>

      {/* Student Financial Hold Notice */}
      {!isAdmin && unpaidCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
          <span>
            You have <strong>{unpaidCount}</strong> unpaid fee voucher(s). Clear your active challan to unlock course registration on the Courses portal.
          </span>
          <a href="/courses">
            <Button size="sm" variant="outline" className="border-amber-400 bg-white text-amber-900 hover:bg-amber-100">
              Go to Courses
            </Button>
          </a>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800"
        >
          <span>{successMsg}</span>
          {!isAdmin && (
            <a href="/courses">
              <Button size="sm" className="bg-[var(--color-primary)] text-white">
                Register Courses Now
              </Button>
            </a>
          )}
        </div>
      )}

      {/* Main Challans Table Card */}
      <Card className="border-[var(--color-border)] bg-[var(--color-bg-card)] shadow-none">
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <Input
                  aria-label="Search fee challans"
                  className="h-9 pl-9 text-sm"
                  placeholder="Search challan, roll no, name..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              {isAdmin && (
                <select
                  className="h-9 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-card)] px-3 text-sm"
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {["ALL", "Unpaid", "Paid", "Overdue"].map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={statusFilter === st ? "default" : "outline"}
                  onClick={() => setStatusFilter(st)}
                  className={
                    statusFilter === st
                      ? "bg-[var(--color-primary)] text-white"
                      : ""
                  }
                >
                  {st === "ALL" ? "All" : st}
                </Button>
              ))}
            </div>
          </div>

          {isAdmin && bulkSummary && (
            <div
              role="status"
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-main)] p-3 text-sm"
            >
              Created <strong>{bulkSummary.created_count}</strong> · Skipped
              duplicates <strong>{bulkSummary.skipped_duplicate_count}</strong>{" "}
              · Skipped dropped{" "}
              <strong>{bulkSummary.skipped_dropped_count}</strong>
            </div>
          )}

          {(error || message) && (
            <p role="alert" className="text-sm text-destructive">
              {message || error}
            </p>
          )}

          {!isAdmin && !profile && !loading && (
            <p className="text-sm text-[var(--color-text-muted)]">
              Your student profile could not be found.
            </p>
          )}

          {loading && !fees.length ? (
            <TableSkeleton rows={5} cols={isAdmin ? 9 : 7} actions={isAdmin} />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">
                      Challan No.
                    </TableHead>
                    {isAdmin && (
                      <>
                        <TableHead className="whitespace-nowrap">
                          Student
                        </TableHead>
                        <TableHead className="whitespace-nowrap">
                          Roll Number
                        </TableHead>
                      </>
                    )}
                    <TableHead className="whitespace-nowrap">
                      Semester
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      Fee Type
                    </TableHead>
                    <TableHead className="whitespace-nowrap">Amount</TableHead>
                    <TableHead className="whitespace-nowrap">
                      Due Date
                    </TableHead>
                    <TableHead className="whitespace-nowrap">Status</TableHead>
                    <TableHead className="whitespace-nowrap">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleFees.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold">
                        {f.challan_no}
                      </TableCell>
                      {isAdmin && (
                        <>
                          <TableCell className="whitespace-nowrap">
                            <StudentLink
                              id={f.student_id}
                              name={f.student_name}
                              rollNumber={f.roll_number}
                              avatarUrl={f.avatar_url}
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs">
                            {f.roll_number}
                          </TableCell>
                        </>
                      )}
                      <TableCell className="whitespace-nowrap">
                        Semester {f.semester}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            f.fee_type === "Combined"
                              ? "secondary"
                              : f.fee_type === "Repeat"
                                ? "destructive"
                                : "outline"
                          }
                        >
                          {f.fee_type || "Regular"}
                        </Badge>
                        {Number(f.backlog_courses_count) > 0 && (
                          <div className="text-xs text-[var(--color-text-muted)]">
                            {f.backlog_courses_count} backlog
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-semibold">
                        PKR {formatAmount(f.amount)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatDate(f.due_date)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={statusVariant(f.status)}>
                          {f.status}
                        </Badge>
                        {f.transaction_ref && (
                          <div className="mt-1 font-mono text-[11px] text-[var(--color-text-muted)]">
                            Ref: {f.transaction_ref}
                          </div>
                        )}
                      </TableCell>

                      {/* Actions Column (Student vs Admin) */}
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setPrintChallan(f)}
                            title="Print / Download SMIU Challan"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span className="ml-1 hidden sm:inline">
                              Challan
                            </span>
                          </Button>

                          {!isAdmin && f.status !== "Paid" && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setCheckoutFee(f);
                                setMessage("");
                                setCheckoutOpen(true);
                              }}
                              className="gap-1 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay Now
                            </Button>
                          )}

                          {isAdmin && (
                            <>
                              {f.status !== "Paid" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={payingId === f.id}
                                  onClick={() => markPaid(f.id)}
                                  className="gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                >
                                  {payingId === f.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                  {payingId === f.id
                                    ? "Verifying..."
                                    : "Verify Paid"}
                                </Button>
                              )}
                              <DeleteConfirmPopover
                                label="fee challan"
                                onConfirm={() => deleteFee(f.id)}
                              />
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}

                  {!loading && visibleFees.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={isAdmin ? 9 : 7}
                        className="h-24 text-center text-[var(--color-text-muted)]"
                      >
                        No fee challans found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Admin: Single Custom Challan Modal with Auto-Suggest */}
      {isAdmin && (
        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            setMessage("");
          }}
        >
          <DialogContent className="w-[95vw] rounded-xl sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Generate Custom Fee Challan</DialogTitle>
              <DialogDescription>
                Search a student by roll number or name to issue a semester or custom voucher.
              </DialogDescription>
            </DialogHeader>

            <form id="fee-form" onSubmit={generate} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label>1. Select Student</Label>
                {pickedStudent ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-primary)] bg-[var(--color-primary)]/5 p-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        name={pickedStudent.name}
                        avatarUrl={pickedStudent.avatar_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-text-main)]">
                          {pickedStudent.name}
                        </p>
                        <p className="truncate font-mono text-xs text-[var(--color-text-muted)]">
                          {pickedStudent.roll_number} ·{" "}
                          {pickedStudent.dept_code || "SMIU"} · Sem{" "}
                          {pickedStudent.semester}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setPickedStudent(null);
                        setStudentQuery("");
                        setForm((prev) => ({ ...prev, student_id: "" }));
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
                      <Input
                        autoFocus
                        placeholder="Type roll number or student name..."
                        className="h-9 pl-9 text-sm"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                      />
                    </div>
                    <div className="max-h-44 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)]">
                      {suggestedStudents.length === 0 ? (
                        <p className="p-3 text-center text-xs text-[var(--color-text-muted)]">
                          No matching students found.
                        </p>
                      ) : (
                        suggestedStudents.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => selectStudentForChallan(s)}
                            className="flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors hover:bg-[var(--color-bg-card)]"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <UserAvatar
                                name={s.name}
                                avatarUrl={s.avatar_url}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-[var(--color-text-main)]">
                                  {s.name}
                                </p>
                                <p className="truncate font-mono text-xs text-[var(--color-text-muted)]">
                                  {s.roll_number} · {s.dept_code || "SMIU"} ·
                                  Sem {s.semester}
                                </p>
                              </div>
                            </div>
                            <Check className="h-4 w-4 shrink-0 text-[var(--color-primary)] opacity-60" />
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="fee-challan">Challan Number</Label>
                  <Input
                    id="fee-challan"
                    required
                    value={form.challan_no}
                    onChange={(e) =>
                      setForm({ ...form, challan_no: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="fee-semester">Semester</Label>
                  <Input
                    id="fee-semester"
                    type="number"
                    min="1"
                    max="8"
                    required
                    value={form.semester}
                    onChange={(e) =>
                      setForm({ ...form, semester: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="fee-amount">Fee Amount (PKR)</Label>
                  <Input
                    id="fee-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    placeholder="45000"
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="fee-due">Due Date</Label>
                  <Input
                    id="fee-due"
                    type="date"
                    required
                    value={form.due_date}
                    onChange={(e) =>
                      setForm({ ...form, due_date: e.target.value })
                    }
                  />
                </div>
              </div>

              {message && (
                <p role="alert" className="text-sm text-destructive">
                  {message}
                </p>
              )}
            </form>

            <DialogFooter>
              <DialogClose
                render={
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full sm:w-auto"
                  >
                    Cancel
                  </Button>
                }
              />
              <Button
                form="fee-form"
                type="submit"
                disabled={saving || !form.student_id}
                className="w-full bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] sm:w-auto"
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  "Issue Challan"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Student Online Payment Checkout Modal */}
      {!isAdmin && (
        <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
          <DialogContent className="w-[95vw] sm:max-w-md">
            <DialogHeader>
              <DialogTitle>SMIU Online Fee Checkout</DialogTitle>
              <DialogDescription>
                Pay your semester fee voucher via JazzCash to unlock course registration immediately.
              </DialogDescription>
            </DialogHeader>
            {checkoutFee && (
              <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-main)] p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Challan No:</span>
                  <strong className="font-mono">{checkoutFee.challan_no}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Roll Number:</span>
                  <strong className="font-mono">
                    {checkoutFee.roll_number || profile?.roll_number || "—"}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)]">Semester:</span>
                  <strong>Semester {checkoutFee.semester}</strong>
                </div>
                <div className="flex justify-between border-t border-[var(--color-border)] pt-2">
                  <span className="text-[var(--color-text-muted)]">Payable Amount:</span>
                  <strong className="text-base text-[var(--color-primary)]">
                    PKR {formatAmount(checkoutFee.amount)}
                  </strong>
                </div>
                <div className="space-y-1 pt-2">
                  <Label htmlFor="checkout-mobile">
                    JazzCash Mobile Account (Optional in Sandbox)
                  </Label>
                  <Input
                    id="checkout-mobile"
                    value={mobile}
                    onChange={(event) => setMobile(event.target.value)}
                    placeholder="03XX-XXXXXXX"
                  />
                </div>
              </div>
            )}
            {message && (
              <p role="alert" className="text-sm text-destructive">
                {message}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setCheckoutOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={checkout}
                disabled={payingId === checkoutFee?.id}
                className="bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
              >
                {payingId === checkoutFee?.id ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Pay Now
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Printable Official SMIU Bank Challan / Receipt Modal */}
      <Dialog
        open={Boolean(printChallan)}
        onOpenChange={(v) => !v && setPrintChallan(null)}
      >
        <DialogContent className="w-[95vw] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>SMIU Official Fee Voucher</DialogTitle>
            <DialogDescription>
              Sindh Madressatul Islam University · Karachi
            </DialogDescription>
          </DialogHeader>

          {printChallan && (
            <div className="space-y-3 rounded-xl border-2 border-dashed border-[var(--color-border)] bg-white p-5 text-sm text-slate-900">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <p className="text-base font-extrabold text-emerald-900">
                    SINDH MADRESSATUL ISLAM UNIVERSITY
                  </p>
                  <p className="text-xs text-slate-500">
                    Aiwan-e-Tijarat Road, Karachi · Student Fee Challan
                  </p>
                </div>
                <Badge
                  className={
                    printChallan.status === "Paid"
                      ? "bg-emerald-600 text-white"
                      : "bg-amber-600 text-white"
                  }
                >
                  {printChallan.status}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <span className="text-slate-500">Challan No:</span>
                  <p className="font-mono font-bold">{printChallan.challan_no}</p>
                </div>
                <div>
                  <span className="text-slate-500">Due Date:</span>
                  <p className="font-semibold">{formatDate(printChallan.due_date)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Student Name:</span>
                  <p className="font-semibold">
                    {printChallan.student_name || profile?.name || user?.name}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Roll Number:</span>
                  <p className="font-mono font-semibold">
                    {printChallan.roll_number || profile?.roll_number || "—"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Semester:</span>
                  <p className="font-semibold">Semester {printChallan.semester}</p>
                </div>
                <div>
                  <span className="text-slate-500">Fee Category:</span>
                  <p className="font-semibold">{printChallan.fee_type || "Regular"}</p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-100 p-3">
                <span className="font-semibold">Total Payable Amount</span>
                <span className="text-lg font-extrabold text-emerald-900">
                  PKR {formatAmount(printChallan.amount)}
                </span>
              </div>

              {printChallan.transaction_ref && (
                <p className="font-mono text-xs text-emerald-700">
                  Payment Verified · Transaction Ref: {printChallan.transaction_ref}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPrintChallan(null)}>
              Close
            </Button>
            <Button
              onClick={() => window.print()}
              className="gap-1.5 bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Floating Payment Receipt Toast */}
      {receipt && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-4 shadow-lg"
        >
          <Badge className="bg-[var(--color-primary)] text-white">
            Payment Verified
          </Badge>
          <p className="mt-2 font-mono text-xs">Ref: {receipt}</p>
          <div className="mt-2.5 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              Print Receipt
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReceipt("")}>
              Dismiss
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}