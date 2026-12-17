import { useEffect, useState } from "react";
import "./App.css";
import JobSearch from "./JobSearch.jsx";

const STATUSES = ["Applied", "Interview", "Offer", "Rejected"];

const EMPTY_FORM = {
  company: "",
  role: "",
  status: "Applied",
  date: "",
  notes: ""
};

async function apiRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`/api${path}`, {
      credentials: "same-origin",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      }
    });
  } catch {
    throw new Error("Cannot connect to backend. Check that both servers are running.");
  }

  if (response.status === 204) return null;

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.warnings?.join(" ") || "Request failed.");
  }

  return data;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("dashboard");
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  const [applications, setApplications] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function checkLogin() {
      try {
        const data = await apiRequest("/auth/me");

        if (active) {
          setUser(data.user);
        }
      } catch {
        // No existing session, show login screen.
      } finally {
        if (active) setCheckingAuth(false);
      }
    }

    checkLogin();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    let active = true;
    setLoading(true);

    async function loadApplications() {
      try {
        const data = await apiRequest("/applications");

        if (active) {
          setApplications(data);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadApplications();

    return () => {
      active = false;
    };
  }, [user?.id]);

  async function handleAuth(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const payload =
        authMode === "register"
          ? authForm
          : {
              email: authForm.email,
              password: authForm.password
            };

      const data = await apiRequest(
        authMode === "register" ? "/auth/register" : "/auth/login",
        {
          method: "POST",
          body: JSON.stringify(payload)
        }
      );

      setApplications([]);
      setAuthForm({ name: "", email: "", password: "" });
      setUser(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });

      setUser(null);
      setView("dashboard");
      setApplications([]);
      setSearch("");
      setStatusFilter("All");
      setFormOpen(false);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  function updateForm(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  }

  async function saveApplication(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const applicationData = {
      company: form.company.trim(),
      role: form.role.trim(),
      status: form.status,
      date: form.date,
      notes: form.notes.trim()
    };

    try {
      if (editingId === null) {
        const newApplication = await apiRequest("/applications", {
          method: "POST",
          body: JSON.stringify(applicationData)
        });

        setApplications((current) => [
          newApplication,
          ...current
        ]);
      } else {
        const updated = await apiRequest(
          `/applications/${editingId}`,
          {
            method: "PUT",
            body: JSON.stringify(applicationData)
          }
        );

        setApplications((current) =>
          current.map((item) =>
            item.id === editingId ? updated : item
          )
        );
      }

      setFormOpen(false);
      setEditingId(null);
      setForm({ ...EMPTY_FORM });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function editApplication(application) {
    setEditingId(application.id);
    setForm({
      company: application.company,
      role: application.role,
      status: application.status,
      date: application.date,
      notes: application.notes || ""
    });
    setFormOpen(true);
    setError("");
  }

  async function deleteApplication(application) {
    if (!window.confirm(`Delete ${application.company}?`)) return;

    try {
      await apiRequest(`/applications/${application.id}`, {
        method: "DELETE"
      });

      setApplications((current) =>
        current.filter((item) => item.id !== application.id)
      );
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  const filtered = applications.filter((application) => {
    const query = search.trim().toLowerCase();

    return (
      (
        application.company.toLowerCase().includes(query) ||
        application.role.toLowerCase().includes(query)
      ) &&
      (statusFilter === "All" ||
        application.status === statusFilter)
    );
  });

  const stats = [
    { label: "Total applications", count: applications.length },
    {
      label: "Interviews",
      count: applications.filter((a) => a.status === "Interview").length
    },
    {
      label: "Offers",
      count: applications.filter((a) => a.status === "Offer").length
    },
    {
      label: "Rejected",
      count: applications.filter((a) => a.status === "Rejected").length
    }
  ];

  if (checkingAuth) {
    return <div className="auth-loading">Checking login...</div>;
  }

  if (!user) {
    return (
      <main className="auth-page">
        <form className="auth-card" onSubmit={handleAuth}>
          <h1>JobTrack</h1>
          <p>Track every opportunity in one place.</p>

          <h2>
            {authMode === "login" ? "Welcome back" : "Create an account"}
          </h2>

          {error && <p className="auth-error" role="alert">{error}</p>}

          {authMode === "register" && (
            <label>
              Full name
              <input
                type="text"
                value={authForm.name}
                required
                maxLength={100}
                onChange={(e) =>
                  setAuthForm({ ...authForm, name: e.target.value })
                }
              />
            </label>
          )}

          <label>
            Email address
            <input
              type="email"
              value={authForm.email}
              required
              autoComplete="email"
              onChange={(e) =>
                setAuthForm({ ...authForm, email: e.target.value })
              }
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={authForm.password}
              required
              minLength={8}
              autoComplete={
                authMode === "login" ? "current-password" : "new-password"
              }
              onChange={(e) =>
                setAuthForm({ ...authForm, password: e.target.value })
              }
            />
          </label>

          <button className="primary-btn auth-submit" disabled={saving}>
            {saving
              ? "Please wait..."
              : authMode === "login"
                ? "Log in"
                : "Create account"}
          </button>

          <button
            type="button"
            className="auth-switch"
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {authMode === "login"
              ? "Don't have an account? Sign up"
              : "Already have an account? Log in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <>
      <header className="site-header">
        <a href="#dashboard" onClick={() => setView("dashboard")} className="brand">JobTrack</a>
        <div className="header-actions">
          <span>Hi, {user.name}</span>
          <button className="logout-btn" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <nav className="app-nav" aria-label="Main navigation">
        {[["dashboard","Dashboard"],["jobs","Find Jobs"],["saved","Saved Jobs"],["resume","My Resume"]].map(([key,label]) => <button key={key} aria-current={view===key?"page":undefined} onClick={()=>setView(key)}>{label}</button>)}
      </nav>
      {view !== "dashboard" ? <main><JobSearch key={user.id} apiRequest={apiRequest} user={user} view={view} onNavigate={setView} onTracked={app=>setApplications(current=>[app,...current.filter(a=>a.id!==app.id)])}/></main> :
      <main id="dashboard">
        <div className="page-heading">
          <div>
            <h1>Your job search, organised.</h1>
            <p>Track applications, interviews and your next opportunity.</p>
          </div>
          <button
            className="primary-btn"
            onClick={() => {
              setEditingId(null);
              setForm({ ...EMPTY_FORM });
              setFormOpen(true);
            }}
          >
            + Add application
          </button>
        </div>

        {error && <div className="notice" role="alert">{error}</div>}

        <section className="stats">
          {stats.map((stat) => (
            <div className="stat-card" key={stat.label}>
              <h2>{stat.label}</h2>
              <p>{stat.count}</p>
            </div>
          ))}
        </section>

        {formOpen && (
          <form className="panel application-form" onSubmit={saveApplication}>
            <h2>{editingId === null ? "Add application" : "Edit application"}</h2>

            <div className="form-grid">
              <label>
                Company
                <input
                  name="company"
                  value={form.company}
                  onChange={updateForm}
                  required
                  maxLength={120}
                />
              </label>

              <label>
                Role
                <input
                  name="role"
                  value={form.role}
                  onChange={updateForm}
                  required
                  maxLength={160}
                />
              </label>

              <label>
                Status
                <select
                  name="status"
                  value={form.status}
                  onChange={updateForm}
                >
                  {STATUSES.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>

              <label>
                Application date
                <input
                  name="date"
                  type="date"
                  value={form.date}
                  onChange={updateForm}
                  required
                />
              </label>

              <label className="full-width">
                Notes
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={updateForm}
                  maxLength={2000}
                />
              </label>
            </div>

            <div className="form-actions">
              <button className="primary-btn" disabled={saving}>
                {saving ? "Saving..." : "Save application"}
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <section className="panel" id="applications">
          <div className="section-heading">
            <h2>Applications</h2>
            <p>Showing {filtered.length} of {applications.length}</p>
          </div>

          <div className="toolbar">
            <label>
              Search company or role
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
              />
            </label>

            <label>
              Status
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All statuses</option>
                {STATUSES.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>

            <button
              className="secondary-btn"
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
              }}
            >
              Clear filters
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Notes</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="empty-message">
                      Loading applications...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-message">
                      No applications found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((application) => (
                    <tr key={application.id}>
                      <td className="company-name">{application.company}</td>
                      <td>{application.role}</td>
                      <td>
                        <span
                          className={
                            "status " + application.status.toLowerCase()
                          }
                        >
                          {application.status}
                        </span>
                      </td>
                      <td>{application.date}</td>
                      <td className="notes-cell">
                        {application.notes || "—"}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="edit-btn"
                            onClick={() => editApplication(application)}
                          >
                            Edit
                          </button>
                          <button
                            className="delete-btn"
                            onClick={() => deleteApplication(application)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer>JobTrack — Your applications, your account.</footer>
      </main>}
    </>
  );
}