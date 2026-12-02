import React, { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";

export function BookingsPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [ratingTarget, setRatingTarget] = useState(null);
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState("");
  const [complaintTarget, setComplaintTarget] = useState(null);
  const [complaintDesc, setComplaintDesc] = useState("");

  const loadBookings = () => {
    apiFetch("/bookings")
      .then((d) => setBookings(d.bookings || []))
      .catch((e) => setErr(e.message));
  };

  useEffect(() => {
    if (user) loadBookings();
  }, [user]);

  const updateStatus = async (id, status) => {
    setErr(""); setMsg("");
    try {
      await apiFetch(`/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMsg(`Booking #${id} marked as ${status}.`);
      loadBookings();
    } catch (e) {
      setErr(e.message);
    }
  };

  const handlePay = async (booking, method) => {
    setErr(""); setMsg("");
    try {
      await apiFetch("/payments", {
        method: "POST",
        body: JSON.stringify({ booking_id: booking.id, method, amount: booking.amount }),
      });
      setMsg(`Payment (${method}) recorded for Booking #${booking.id}!`);
      loadBookings();
    } catch (e) {
      setErr(e.message);
    }
  };

  const submitRating = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/bookings/${ratingTarget}/rating`, {
        method: "POST",
        body: JSON.stringify({ score, comment }),
      });
      setMsg("Rating submitted!");
      setRatingTarget(null);
      setComment("");
    } catch (e2) {
      setErr(e2.message);
    }
  };

  const submitComplaint = async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/complaints", {
        method: "POST",
        body: JSON.stringify({ booking_id: complaintTarget, category: "service_issue", description: complaintDesc }),
      });
      setMsg("Complaint submitted to Admin.");
      setComplaintTarget(null);
      setComplaintDesc("");
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-stone-900">My Bookings & Requests</h2>
      {msg && <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">{msg}</div>}
      {err && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{err}</div>}

      {bookings.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-stone-500 border border-stone-200">
          No bookings yet. Visit the Marketplace to book a labourer or machinery.
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div key={b.id} className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-stone-900">
                    #{b.id} • {b.booking_type === "machinery" ? b.machinery_title || "Machinery" : "Labourer Booking"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-stone-100 text-stone-700">
                    {b.status}
                  </span>
                  {b.payment_status && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-green-100 text-green-800">
                      Payment: {b.payment_status} ({b.payment_method})
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 mt-1">
                  Date: {String(b.booking_date).slice(0, 10)} • Farmer: {b.farmer_name} • Provider: {b.provider_name} • Amount: ₹{b.amount}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {user.id === b.provider_id && b.status === "pending" && (
                  <>
                    <button onClick={() => updateStatus(b.id, "accepted")} className="px-3 py-1.5 rounded-lg bg-green-700 text-white text-xs font-semibold">Accept</button>
                    <button onClick={() => updateStatus(b.id, "rejected")} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold">Reject</button>
                  </>
                )}
                {b.status === "accepted" && (
                  <>
                    <button onClick={() => updateStatus(b.id, "completed")} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">Mark Completed</button>
                    {user.id === b.farmer_id && !b.payment_status && (
                      <>
                        <button onClick={() => handlePay(b, "razorpay")} className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold">Pay Razorpay (Test)</button>
                        <button onClick={() => handlePay(b, "upi_in_person")} className="px-3 py-1.5 rounded-lg bg-stone-700 text-white text-xs font-semibold">Cash/UPI Paid</button>
                      </>
                    )}
                  </>
                )}
                {b.status === "completed" && (
                  <button onClick={() => setRatingTarget(b.id)} className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold">
                    Rate
                  </button>
                )}
                <button onClick={() => setComplaintTarget(b.id)} className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-semibold">
                  Report Issue
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {ratingTarget && (
        <form onSubmit={submitRating} className="rounded-2xl bg-white p-5 border border-amber-300 shadow space-y-3">
          <h3 className="font-bold text-sm">Rate Booking #{ratingTarget}</h3>
          <div className="flex gap-3 items-center">
            <select value={score} onChange={(e) => setScore(Number(e.target.value))} className="border rounded-lg px-3 py-2 text-sm">
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
            </select>
            <input placeholder="Comment..." value={comment} onChange={(e) => setComment(e.target.value)} className="flex-1 border rounded-lg px-3 py-2 text-sm" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-green-700 text-white text-sm font-semibold">Submit</button>
            <button type="button" onClick={() => setRatingTarget(null)} className="px-3 py-2 text-xs text-stone-500">Cancel</button>
          </div>
        </form>
      )}

      {complaintTarget && (
        <form onSubmit={submitComplaint} className="rounded-2xl bg-white p-5 border border-red-300 shadow space-y-3">
          <h3 className="font-bold text-sm">Report Issue for Booking #{complaintTarget}</h3>
          <div className="flex gap-3">
            <input required placeholder="Describe the issue..." value={complaintDesc} onChange={(e) => setComplaintDesc(e.target.value)} className="flex-1 border rounded-lg px-3 py-2 text-sm" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold">Submit</button>
            <button type="button" onClick={() => setComplaintTarget(null)} className="px-3 py-2 text-xs text-stone-500">Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
