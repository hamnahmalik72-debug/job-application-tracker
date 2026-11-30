import { useEffect, useState } from "react";
import "./App.css";

const STORAGE_KEY = "jobtrack.react.applications.v1";

const STATUSES = [
  "Applied",
  "Interview",
  "Offer",
  "Rejected"
];

const EMPTY_FORM = {
  company: "",
  role: "",
  status: "Applied",
  date: "",
  notes: ""
};

// Browser mein pehle save ki hui applications parho.
function loadApplications() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved === null) {
      return { items: [], error: "" };
    }

    const items = JSON.parse(saved);

    const valid =
      Array.isArray(items) &&
      items.every((item) =>
        item !== null &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.company === "string" &&
        typeof item.role === "string" &&
        typeof item.date === "string" &&
        typeof item.notes === "string" &&
        STATUSES.includes(item.status)
      );

    if (
      !valid ||
      new Set(items.map((item) => item.id)).size !== items.length
    ) {
      throw new Error("Invalid saved data");
    }

    return { items, error: "" };
  } catch {
    return {
      items: [],
      error:
        "Saved data could not be read. Changes will stay in this tab only."
    };
  }
}

export default function App() {
  // App ka data aur screen ki current situation.
  const [loaded] = useState(loadApplications);

  const [applications, setApplications] =
    useState(loaded.items);

  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] =
    useState("All");

  const [formOpen, setFormOpen] =
    useState(false);

  const [editingId, setEditingId] =
    useState(null);

  const [form, setForm] =
    useState({ ...EMPTY_FORM });

  const [formError, setFormError] =
    useState("");

  const [saveError, setSaveError] =
    useState("");

  // Applications change hon to browser mein save karo.
  useEffect(() => {
    // Unreadable saved data ko overwrite na karo.
    if (loaded.error) return;

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(applications)
      );

      setSaveError("");
    } catch {
      setSaveError(
        "Could not save changes. Keep this tab open and try again."
      );
    }
  }, [applications, loaded.error]);

  // Search aur status ke hisaab se table ki list.
  const searchText = search.trim().toLowerCase();

  const visibleApplications = applications.filter(
    (application) => {
      const matchesSearch =
        application.company
          .toLowerCase()
          .includes(searchText) ||
        application.role
          .toLowerCase()
          .includes(searchText);

      const matchesStatus =
        statusFilter === "All" ||
        application.status === statusFilter;

      return matchesSearch && matchesStatus;
    }
  );

  // Dashboard counts poori list se calculate hote hain.
  const stats = [
    {
      label: "Total applications",
      value: applications.length
    },
    {
      label: "Interviews",
      value: applications.filter(
        (application) => application.status === "Interview"
      ).length
    },
    {
      label: "Offers",
      value: applications.filter(
        (application) => application.status === "Offer"
      ).length
    },
    {
      label: "Rejected",
      value: applications.filter(
        (application) => application.status === "Rejected"
      ).length
    }
  ];

  function openAddForm() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setFormError("");
  }

  // Input ka name decide karta hai kaunsi field update hogi.
  function updateForm(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  }

  function saveApplication(event) {
    event.preventDefault();

    const company = form.company.trim();
    const role = form.role.trim();

    if (!company || !role || !form.date) {
      setFormError(
        "Please enter a company, role and application date."
      );

      return;
    }

    const application = {
      id: editingId ?? crypto.randomUUID(),
      company,
      role,
      status: form.status,
      date: form.date,
      notes: form.notes.trim()
    };

    if (editingId === null) {
      // Nayi application list ke start mein add karo.
      setApplications((current) => [
        application,
        ...current
      ]);
    } else {
      // Matching ID wali application update karo.
      setApplications((current) =>
        current.map((item) =>
          item.id === editingId ? application : item
        )
      );
    }

    closeForm();
  }

  function editApplication(application) {
    const { id, ...details } = application;

    setEditingId(id);
    setForm(details);
    setFormError("");
    setFormOpen(true);
  }

  function deleteApplication(application) {
    const confirmed = window.confirm(
      "Delete the application at " + application.company + "?"
    );

    if (!confirmed) return;

    setApplications((current) =>
      current.filter(
        (item) => item.id !== application.id
      )
    );

    if (editingId === application.id) {
      closeForm();
    }
  }

  return (
    <>
      <header className="site-header">
        <a className="brand" href="#dashboard">
          JobTrack
        </a>

        <a href="#applications">
          Applications
        </a>
      </header>

      <main id="dashboard">
        <div className="page-heading">
          <div>
            <h1>Your job search, organised.</h1>

            <p>
              Track applications, interviews and your next opportunity.
            </p>
          </div>

          <button
            className="primary-btn"
            type="button"
            onClick={openAddForm}
          >
            + Add application
          </button>
        </div>

        {(loaded.error || saveError) && (
          <div className="notice" role="alert">
            {loaded.error || saveError}
          </div>
        )}

        <section
          className="stats"
          aria-label="Application summary"
        >
          {stats.map((stat) => (
            <div className="stat-card" key={stat.label}>
              <h2>{stat.label}</h2>
              <p>{stat.value}</p>
            </div>
          ))}
        </section>

        {formOpen && (
          <form
            className="panel application-form"
            key={editingId ?? "new"}
            onSubmit={saveApplication}
            aria-labelledby="form-heading"
          >
            <h2 id="form-heading">
              {editingId === null
                ? "Add application"
                : "Edit application"}
            </h2>

            {formError && (
              <div className="notice" role="alert">
                {formError}
              </div>
            )}

            <div className="form-grid">
              <label htmlFor="company">
                Company

                <input
                  id="company"
                  name="company"
                  value={form.company}
                  onChange={updateForm}
                  placeholder="e.g. Microsoft"
                  maxLength={120}
                  required
                  autoFocus
                />
              </label>

              <label htmlFor="role">
                Role

                <input
                  id="role"
                  name="role"
                  value={form.role}
                  onChange={updateForm}
                  placeholder="e.g. Frontend Developer"
                  maxLength={160}
                  required
                />
              </label>

              <label htmlFor="status">
                Status

                <select
                  id="status"
                  name="status"
                  value={form.status}
                  onChange={updateForm}
                >
                  {STATUSES.map((status) => (
                    <option key={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>

              <label htmlFor="date">
                Application date

                <input
                  id="date"
                  name="date"
                  type="date"
                  value={form.date}
                  onChange={updateForm}
                  required
                />
              </label>

              <label
                className="full-width"
                htmlFor="notes"
              >
                Notes (optional)

                <textarea
                  id="notes"
                  name="notes"
                  value={form.notes}
                  onChange={updateForm}
                  maxLength={2000}
                  placeholder="Recruiter details, interview preparation..."
                />
              </label>
            </div>

            <div className="form-actions">
              <button
                className="primary-btn"
                type="submit"
              >
                {editingId === null
                  ? "Save application"
                  : "Update application"}
              </button>

              <button
                className="secondary-btn"
                type="button"
                onClick={closeForm}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <section
          className="panel"
          id="applications"
          aria-labelledby="applications-heading"
        >
          <div className="section-heading">
            <h2 id="applications-heading">
              Applications
            </h2>

            <p aria-live="polite">
              Showing {visibleApplications.length} of{" "}
              {applications.length}
            </p>
          </div>

          <div className="toolbar">
            <label htmlFor="search">
              Search company or role

              <input
                id="search"
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Start typing..."
              />
            </label>

            <label htmlFor="filter">
              Status

              <select
                id="filter"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value)
                }
              >
                <option value="All">
                  All statuses
                </option>

                {STATUSES.map((status) => (
                  <option key={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>

            <button
              className="secondary-btn"
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("All");
              }}
            >
              Clear filters
            </button>
          </div>

          <div
            className="table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Applications table"
          >
            <table>
              <thead>
                <tr>
                  {[
                    "Company",
                    "Role",
                    "Status",
                    "Date",
                    "Notes",
                    "Actions"
                  ].map((heading) => (
                    <th scope="col" key={heading}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {visibleApplications.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="empty-message"
                    >
                      {applications.length === 0
                        ? "No applications yet. Add your first one above."
                        : "No matches. Try changing your search or filters."}
                    </td>
                  </tr>
                ) : (
                  visibleApplications.map((application) => (
                    <tr key={application.id}>
                      <td className="company-name">
                        {application.company}
                      </td>

                      <td>
                        {application.role}
                      </td>

                      <td>
                        <span
                          className={
                            "status " +
                            application.status.toLowerCase()
                          }
                        >
                          {application.status}
                        </span>
                      </td>

                      <td>
                        <time dateTime={application.date}>
                          {application.date}
                        </time>
                      </td>

                      <td className="notes-cell">
                        {application.notes || "—"}
                      </td>

                      <td>
                        <div className="row-actions">
                          <button
                            className="edit-btn"
                            type="button"
                            aria-label={
                              "Edit application at " +
                              application.company
                            }
                            onClick={() =>
                              editApplication(application)
                            }
                          >
                            Edit
                          </button>

                          <button
                            className="delete-btn"
                            type="button"
                            aria-label={
                              "Delete application at " +
                              application.company
                            }
                            onClick={() =>
                              deleteApplication(application)
                            }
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

        <footer>
          {loaded.error || saveError
            ? "Browser saving needs attention — see the message above."
            : "Saved in this browser. Your applications stay after a refresh."}
        </footer>
      </main>
    </>
  );
}