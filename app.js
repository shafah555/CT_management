// ==============================
// Simple Frontend State & Mock DB
// ==============================

const STORAGE_KEY = 'ruet_ct_auth';

// Sequential selection state for student dashboard
const studentSelectionState = {
  year: null,      // Selected year (e.g., '3')
  term: null,       // Selected term: 'odd' or 'even'
  courseId: null,  // Selected course ID or 'all' for all courses
};

const mockUsers = [
  {
    id: 1,
    name: 'Student',
    email: 'student@ruet.ac.bd',
    password: '123456',
    role: 'student',
  },
  {
    id: 2,
    name: 'Teacher',
    email: 'teacher@ruet.ac.bd',
    password: '123456',
    role: 'teacher',
  },
  {
    id: 3,
    name: 'System Admin',
    email: 'admin@ruet.ac.bd',
    password: '123456',
    role: 'admin',
  },
];

// Simple in-memory course and enrollment data
const mockData = {
  courses: [
    {
      id: 'CSE-3101',
      title: 'Database',
      semester: '3-1', // year-term representation
      teachers: [2],
    },
    {
      id: 'CSE-3203',
      title: 'Computer Networks',
      semester: '3-1',
      teachers: [2],
    },
  ],
  enrollments: [
    {
      courseId: 'CSE-3101',
      studentId: 1,
    },
    {
      courseId: 'CSE-3203',
      studentId: 1,
    },
  ],
  marks: {
    // courseId: { studentId: { ct1, ct2, ct3, ct4, assignment, attendance } }
  },
};

// ==============================
// Utility Functions
// ==============================

function setStatus(message, type = 'info') {
  const status = document.getElementById('topbar-status');
  if (!status) return;
  status.textContent = message;
  status.className = 'topbar-status';
  if (type === 'error') {
    status.style.borderColor = '#f97373';
    status.style.color = '#fecaca';
  } else if (type === 'success') {
    status.style.borderColor = '#4ade80';
    status.style.color = '#bbf7d0';
  } else {
    status.style.borderColor = 'rgba(56,189,248,0.6)';
    status.style.color = '#bae6fd';
  }
}

function fakeApi(fn, delay = 500) {
  setStatus('Processing...', 'info');
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        const result = fn();
        setStatus('Completed', 'success');
        resolve(result);
      } catch (err) {
        console.error(err);
        setStatus('Error', 'error');
        reject(err);
      }
    }, delay);
  });
}

function saveAuth(user) {
  const payload = {
    token: `token-${user.id}-${Date.now()}`,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

function loadAuth() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (Date.now() > data.expiresAt) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function clearAuth() {
  localStorage.removeItem(STORAGE_KEY);
}

// ==============================
// Routing & Role Guard
// ==============================

let currentAuth = null;

const routes = {
  student: ['student-dashboard'],
  teacher: ['teacher-dashboard', 'teacher-course'],
  admin: ['admin-dashboard', 'admin-users', 'admin-courses', 'admin-enrollments'],
};

function showView(viewId) {
  const loginView = document.getElementById('login-view');
  const mainLayout = document.getElementById('main-layout');
  if (viewId === 'login') {
    loginView.classList.add('view--active');
    mainLayout.classList.remove('view--active');
    return;
  }
  loginView.classList.remove('view--active');
  mainLayout.classList.add('view--active');
}

function setActiveSidebar(id) {
  document.querySelectorAll('.sidebar-link').forEach((el) => {
    if (el.dataset.page === id) {
      el.classList.add('sidebar-link--active');
    } else {
      el.classList.remove('sidebar-link--active');
    }
  });
}

function requireRole(page) {
  if (!currentAuth) {
    autoLogout('Session expired. Please login again.');
    return false;
  }
  const role = currentAuth.user.role;
  const allowed = routes[role] || [];
  if (!allowed.includes(page)) {
    alert('Access denied for your role.');
    return false;
  }
  return true;
}

function autoLogout(message) {
  clearAuth();
  currentAuth = null;
  showView('login');
  document.getElementById('login-error').textContent = message || '';
}

// ==============================
// Rendering Helpers
// ==============================

function renderSidebar() {
  const nav = document.getElementById('sidebar-menu');
  const nameEl = document.getElementById('user-name');
  const roleEl = document.getElementById('user-role');

  if (!currentAuth) return;

  const role = currentAuth.user.role;
  nameEl.textContent = currentAuth.user.name;
  roleEl.textContent = role.toUpperCase();

  const itemsByRole = {
    student: [
      { id: 'student-dashboard', label: 'Dashboard', hint: 'Courses' },
    ],
    teacher: [
      { id: 'teacher-dashboard', label: 'Dashboard', hint: 'My Courses' },
    ],
    admin: [
      { id: 'admin-dashboard', label: 'Overview', hint: 'Summary' },
      { id: 'admin-users', label: 'Users', hint: 'Accounts' },
      { id: 'admin-courses', label: 'Courses', hint: 'Setup' },
      { id: 'admin-enrollments', label: 'Enrollments', hint: 'Assign' },
    ],
  };

  const items = itemsByRole[role] || [];
  nav.innerHTML = '';
  items.forEach((item, idx) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'sidebar-link' + (idx === 0 ? ' sidebar-link--active' : '');
    el.dataset.page = item.id;
    el.innerHTML = `<span>${item.label}</span><small>${item.hint}</small>`;
    el.addEventListener('click', () => navigateTo(item.id));
    nav.appendChild(el);
  });
}

function setPageTitle(title) {
  const el = document.getElementById('page-title');
  el.textContent = title;
}

// ==============================
// Student Views
// ==============================

function parseYearAndTerm(semester) {
  if (!semester) {
    return { year: 'unknown', term: 'unknown' };
  }
  // Accept formats like "3-1", "L3 T1", "Level-3 Term-1"
  const match31 = semester.match(/(\d)\s*[- ]\s*(\d)/i);
  if (match31) {
    const year = match31[1];
    const termNum = match31[2];
    return { year, term: termNum === '1' ? 'odd' : 'even' };
  }
  const matchLT = semester.match(/L?(\d)\s*T?(\d)/i);
  if (matchLT) {
    const year = matchLT[1];
    const termNum = matchLT[2];
    return { year, term: termNum === '1' ? 'odd' : 'even' };
  }
  return { year: 'unknown', term: 'unknown' };
}

function formatYearOrdinal(year) {
  const num = parseInt(year);
  if (isNaN(num)) return year + ' year';
  const suffixes = ['th', 'st', 'nd', 'rd'];
  const v = num % 100;
  return num + (suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]) + ' year';
}

function getStudentCourses(studentId) {
  return mockData.enrollments
    .filter((e) => e.studentId === studentId)
    .map((e) => mockData.courses.find((c) => c.id === e.courseId))
    .filter(Boolean);
}

function renderStudentDashboard() {
  if (!requireRole('student-dashboard')) return;
  setPageTitle('Student Dashboard');

  const studentId = currentAuth.user.id;
  const courses = getStudentCourses(studentId);
  const content = document.getElementById('content-area');

  if (!courses.length) {
    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>No Enrolled Courses</h2>
        </div>
        <p class="muted">You are not enrolled in any course yet.</p>
      </div>
    `;
    return;
  }

  // Build year and term metadata
  const courseMeta = courses.map((c) => ({
    course: c,
    ...parseYearAndTerm(c.semester),
  }));

  const years = Array.from(
    new Set(courseMeta.map((c) => c.year).filter((y) => y && y !== 'unknown')),
  ).sort();

  let html = '<div class="card mb-2">';
  html += '<div class="section-title">Select Course Information</div>';
  html += '<div class="grid grid-2">';

  // Step 1: Year Selection (always shown)
  html += '<div class="form-group">';
  html += '<label for="select-year">Year</label>';
  html += '<select id="select-year">';
  html += '<option value="">-- Select Year --</option>';
  years.forEach((y) => {
    html += `<option value="${y}" ${
      studentSelectionState.year === y ? 'selected' : ''
    }>${formatYearOrdinal(y)}</option>`;
  });
  html += '</select>';
  html += '</div>';

  // Step 2: Odd/Even Selection (only shown if year is selected)
  if (studentSelectionState.year) {
    html += '<div class="form-group">';
    html += '<label for="select-term">Section (Odd / Even)</label>';
    html += '<select id="select-term">';
    html += '<option value="">-- Select Section --</option>';
    html += `<option value="odd" ${
      studentSelectionState.term === 'odd' ? 'selected' : ''
    }>Odd</option>`;
    html += `<option value="even" ${
      studentSelectionState.term === 'even' ? 'selected' : ''
    }>Even</option>`;
    html += '</select>';
    html += '</div>';
  }

  // Step 3: Course Selection (only shown if year and term are selected)
  if (studentSelectionState.year && studentSelectionState.term) {
    const filteredMeta = courseMeta.filter(
      (cm) =>
        cm.year === studentSelectionState.year &&
        cm.term === studentSelectionState.term,
    );
    const filteredCourses = filteredMeta.map((cm) => cm.course);

    if (filteredCourses.length > 0) {
      html += '<div class="form-group">';
      html += '<label for="select-course">Course</label>';
      html += '<select id="select-course">';
      html += '<option value="">-- Select Course --</option>';
      html += `<option value="all" ${
        studentSelectionState.courseId === 'all' ? 'selected' : ''
      }>All Courses</option>`;
      filteredCourses.forEach((c) => {
        html += `<option value="${c.id}" ${
          studentSelectionState.courseId === c.id ? 'selected' : ''
        }>${c.id} - ${c.title}</option>`;
      });
      html += '</select>';
      html += '</div>';
    }
  }

  html += '</div>';
  html += '</div>';

  // Step 4: Display Marks (only shown if course is selected)
  if (
    studentSelectionState.year &&
    studentSelectionState.term &&
    studentSelectionState.courseId
  ) {
    const filteredMeta = courseMeta.filter(
      (cm) =>
        cm.year === studentSelectionState.year &&
        cm.term === studentSelectionState.term,
    );
    const filteredCourses = filteredMeta.map((cm) => cm.course);

    let displayCourses = filteredCourses;
    if (studentSelectionState.courseId !== 'all') {
      displayCourses = filteredCourses.filter(
        (c) => c.id === studentSelectionState.courseId,
      );
    }

    if (displayCourses.length > 0) {
      const cards = displayCourses
        .map((c) => {
          const marks =
            (mockData.marks[c.id] && mockData.marks[c.id][studentId]) || {};
          const total =
            (marks.ct1 || 0) +
            (marks.ct2 || 0) +
            (marks.ct3 || 0) +
            (marks.ct4 || 0) +
            (marks.assignment || 0) +
            (marks.attendance || 0);
          return `
            <div class="card">
              <div class="card-header">
                <div>
                  <h2>${c.id} - ${c.title}</h2>
                  <p>${c.semester}</p>
                </div>
                <span class="pill">CA: ${total.toFixed(1)} / 40</span>
              </div>
              <div class="stat-row">
                <span>Class Tests (4)</span>
                <span>${[
                  marks.ct1,
                  marks.ct2,
                  marks.ct3,
                  marks.ct4,
                ]
                  .map((m) => (m == null ? '-' : m))
                  .join(', ')}</span>
              </div>
              <div class="stat-row">
                <span>Assignment</span>
                <span>${marks.assignment ?? '-'} / 10</span>
              </div>
              <div class="stat-row">
                <span>Attendance</span>
                <span>${marks.attendance ?? '-'} / 10</span>
              </div>
              <div class="flex-end mt-1">
                <button class="btn btn-secondary" data-course="${c.id}">
                  View Detail
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      html += `<div class="grid grid-2">${cards}</div>`;
    } else {
      html += `
        <div class="card">
          <div class="card-header">
            <h2>No Courses Found</h2>
          </div>
          <p class="muted">No courses match your selection criteria.</p>
        </div>
      `;
    }
  }

  content.innerHTML = html;

  // Event listeners for sequential selection
  const yearSelect = document.getElementById('select-year');
  if (yearSelect) {
    yearSelect.addEventListener('change', (e) => {
      studentSelectionState.year = e.target.value || null;
      studentSelectionState.term = null;
      studentSelectionState.courseId = null;
      renderStudentDashboard();
    });
  }

  const termSelect = document.getElementById('select-term');
  if (termSelect) {
    termSelect.addEventListener('change', (e) => {
      studentSelectionState.term = e.target.value || null;
      studentSelectionState.courseId = null;
      renderStudentDashboard();
    });
  }

  const courseSelect = document.getElementById('select-course');
  if (courseSelect) {
    courseSelect.addEventListener('change', (e) => {
      studentSelectionState.courseId = e.target.value || null;
      renderStudentDashboard();
    });
  }

  // View Detail buttons
  content.querySelectorAll('button[data-course]').forEach((btn) => {
    btn.addEventListener('click', () =>
      renderStudentCourseDetail(btn.dataset.course),
    );
  });
}

function renderStudentCourseDetail(courseId) {
  if (!requireRole('student-dashboard')) return;
  const course = mockData.courses.find((c) => c.id === courseId);
  if (!course) return;
  setPageTitle(`Course Detail · ${course.id}`);

  const studentId = currentAuth.user.id;
  const content = document.getElementById('content-area');
  const marks =
    (mockData.marks[course.id] && mockData.marks[course.id][studentId]) || {};
  const total =
    (marks.ct1 || 0) +
    (marks.ct2 || 0) +
    (marks.ct3 || 0) +
    (marks.ct4 || 0) +
    (marks.assignment || 0) +
    (marks.attendance || 0);

  content.innerHTML = `
    <div class="card mb-2">
      <div class="flex-between">
        <div>
          <div class="section-title">Course</div>
          <h2>${course.id} - ${course.title}</h2>
          <p class="section-subtitle">${course.semester}</p>
        </div>
        <div>
          <div class="section-title">Total CA</div>
          <h2>${total.toFixed(1)} / 40</h2>
        </div>
      </div>
      <p class="muted">You can only see your own marks. For any discrepancy, contact your course teacher.</p>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <div class="section-title">Class Tests</div>
        <div class="stat-row"><span>CT 1</span><span>${marks.ct1 ?? '-'}</span></div>
        <div class="stat-row"><span>CT 2</span><span>${marks.ct2 ?? '-'}</span></div>
        <div class="stat-row"><span>CT 3</span><span>${marks.ct3 ?? '-'}</span></div>
        <div class="stat-row"><span>CT 4</span><span>${marks.ct4 ?? '-'}</span></div>
      </div>
      <div class="card">
        <div class="section-title">Assignment & Attendance</div>
        <div class="stat-row"><span>Assignment</span><span>${marks.assignment ?? '-'} / 10</span></div>
        <div class="stat-row"><span>Attendance</span><span>${marks.attendance ?? '-'} / 10</span></div>
      </div>
    </div>
    <div class="flex-end mt-2">
      <button class="btn btn-secondary" id="back-to-student-dashboard">Back to Dashboard</button>
    </div>
  `;

  document
    .getElementById('back-to-student-dashboard')
    .addEventListener('click', () => navigateTo('student-dashboard'));
}

// ==============================
// Teacher Views
// ==============================

function getTeacherCourses(teacherId) {
  return mockData.courses.filter((c) => (c.teachers || []).includes(teacherId));
}

function renderTeacherDashboard() {
  if (!requireRole('teacher-dashboard')) return;
  setPageTitle('Teacher Dashboard');

  const teacherId = currentAuth.user.id;
  const courses = getTeacherCourses(teacherId);
  const content = document.getElementById('content-area');

  if (!courses.length) {
    content.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>No Assigned Courses</h2>
        </div>
        <p class="muted">You are not assigned to any course yet.</p>
      </div>
    `;
    return;
  }

  const cards = courses
    .map(
      (c) => `
      <div class="card">
        <div class="card-header">
          <div>
            <h2>${c.id} - ${c.title}</h2>
            <p>${c.semester}</p>
          </div>
          <span class="pill">Manage Marks</span>
        </div>
        <p class="muted">Click manage to enter CT, assignment, and attendance marks.</p>
        <div class="flex-end mt-1">
          <button class="btn btn-primary" data-course="${c.id}">Open Course</button>
        </div>
      </div>
    `,
    )
    .join('');

  content.innerHTML = `<div class="grid grid-2">${cards}</div>`;

  content.querySelectorAll('button[data-course]').forEach((btn) => {
    btn.addEventListener('click', () =>
      renderTeacherCourse(btn.dataset.course),
    );
  });
}

function renderTeacherCourse(courseId) {
  if (!requireRole('teacher-course')) return;
  const course = mockData.courses.find((c) => c.id === courseId);
  if (!course) return;
  setPageTitle(`Course · ${course.id}`);

  const content = document.getElementById('content-area');
  const enrolled = mockData.enrollments.filter(
    (e) => e.courseId === course.id,
  );
  const rows = enrolled
    .map((e, idx) => {
      const student = mockUsers.find((u) => u.id === e.studentId);
      const m =
        (mockData.marks[course.id] &&
          mockData.marks[course.id][e.studentId]) || {};
      return `
        <tr data-student="${e.studentId}">
          <td>${idx + 1}</td>
          <td>${student ? student.name : 'Student ' + e.studentId}</td>
          <td>${student ? student.email : '-'}</td>
          <td><input type="number" min="0" max="10" step="0.5" value="${
            m.ct1 ?? ''
          }" class="mark-input" data-field="ct1" /></td>
          <td><input type="number" min="0" max="10" step="0.5" value="${
            m.ct2 ?? ''
          }" class="mark-input" data-field="ct2" /></td>
          <td><input type="number" min="0" max="10" step="0.5" value="${
            m.ct3 ?? ''
          }" class="mark-input" data-field="ct3" /></td>
          <td><input type="number" min="0" max="10" step="0.5" value="${
            m.ct4 ?? ''
          }" class="mark-input" data-field="ct4" /></td>
          <td><input type="number" min="0" max="10" step="0.5" value="${
            m.assignment ?? ''
          }" class="mark-input" data-field="assignment" /></td>
          <td><input type="number" min="0" max="10" step="0.5" value="${
            m.attendance ?? ''
          }" class="mark-input" data-field="attendance" /></td>
          <td>${calculateTotal(m).toFixed(1)}</td>
        </tr>
      `;
    })
    .join('');

  content.innerHTML = `
    <div class="card mb-2">
      <div class="flex-between">
        <div>
          <div class="section-title">Course</div>
          <h2>${course.id} - ${course.title}</h2>
          <p class="section-subtitle">${course.semester}</p>
        </div>
        <div class="chips">
          <span class="chip">CT ×4</span>
          <span class="chip">Assignment 10</span>
          <span class="chip">Attendance 10</span>
          <span class="chip">Total 40</span>
        </div>
      </div>
      <div class="alert alert-info">
        Enter marks between 0 and 10. Values outside range will be highlighted and not saved.
      </div>
      <div id="teacher-course-error" class="form-error"></div>
    </div>
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Student</th>
            <th>Email</th>
            <th>CT1</th>
            <th>CT2</th>
            <th>CT3</th>
            <th>CT4</th>
            <th>Assign</th>
            <th>Att.</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="10">No enrolled students.</td></tr>'}
        </tbody>
      </table>
    </div>
    <div class="flex-end mt-2">
      <button class="btn btn-secondary" id="export-excel">Export Excel</button>
      <button class="btn btn-secondary" id="export-pdf">Export PDF</button>
      <button class="btn btn-primary" id="save-marks">Save Marks</button>
    </div>
    <div class="flex-end mt-1">
      <button class="btn btn-ghost" id="back-to-teacher-dashboard">Back to Dashboard</button>
    </div>
  `;

  document
    .getElementById('save-marks')
    .addEventListener('click', () => saveTeacherMarks(course.id));
  document
    .getElementById('back-to-teacher-dashboard')
    .addEventListener('click', () => navigateTo('teacher-dashboard'));
  document
    .getElementById('export-excel')
    .addEventListener('click', () => exportCourseExcel(course.id));
  document
    .getElementById('export-pdf')
    .addEventListener('click', () => exportCoursePdf(course.id));
}

function calculateTotal(m) {
  return (
    (Number(m.ct1) || 0) +
    (Number(m.ct2) || 0) +
    (Number(m.ct3) || 0) +
    (Number(m.ct4) || 0) +
    (Number(m.assignment) || 0) +
    (Number(m.attendance) || 0)
  );
}

function saveTeacherMarks(courseId) {
  const errorEl = document.getElementById('teacher-course-error');
  errorEl.textContent = '';
  const table = document.querySelector('tbody');
  const rows = Array.from(table.querySelectorAll('tr[data-student]'));

  const updates = {};
  let hasError = false;

  rows.forEach((row) => {
    const studentId = Number(row.dataset.student);
    const inputs = row.querySelectorAll('.mark-input');
    const markObj = {};
    inputs.forEach((input) => {
      const field = input.dataset.field;
      const value = input.value.trim();
      if (value === '') {
        input.classList.remove('input-error');
        return;
      }
      const num = Number(value);
      if (Number.isNaN(num) || num < 0 || num > 10) {
        input.classList.add('input-error');
        hasError = true;
      } else {
        input.classList.remove('input-error');
        markObj[field] = num;
      }
    });
    updates[studentId] = markObj;
  });

  if (hasError) {
    errorEl.textContent =
      'Some values are invalid. Please keep all marks between 0 and 10.';
    return;
  }

  fakeApi(() => {
    if (!mockData.marks[courseId]) mockData.marks[courseId] = {};
    Object.entries(updates).forEach(([sid, m]) => {
      const existing = mockData.marks[courseId][sid] || {};
      mockData.marks[courseId][sid] = { ...existing, ...m };
    });
  }).then(() => {
    // Re-render to update totals
    renderTeacherCourse(courseId);
  });
}

function exportCourseExcel(courseId) {
  const course = mockData.courses.find((c) => c.id === courseId);
  if (!course) return;
  const enrolled = mockData.enrollments.filter(
    (e) => e.courseId === course.id,
  );

  const header = [
    'Student Name',
    'Email',
    'CT1',
    'CT2',
    'CT3',
    'CT4',
    'Assignment',
    'Attendance',
    'Total',
  ];

  const rows = enrolled.map((e) => {
    const student = mockUsers.find((u) => u.id === e.studentId);
    const m =
      (mockData.marks[course.id] &&
        mockData.marks[course.id][e.studentId]) || {};
    const total = calculateTotal(m);
    return [
      student ? student.name : '',
      student ? student.email : '',
      m.ct1 ?? '',
      m.ct2 ?? '',
      m.ct3 ?? '',
      m.ct4 ?? '',
      m.assignment ?? '',
      m.attendance ?? '',
      total.toFixed(1),
    ].join(',');
  });

  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `${course.id}-marks.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportCoursePdf() {
  // Lightweight approach: use print with table only
  window.print();
}

// ==============================
// Admin Views
// ==============================

function renderAdminDashboard() {
  if (!requireRole('admin-dashboard')) return;
  setPageTitle('Admin Overview');
  const content = document.getElementById('content-area');

  const totalUsers = mockUsers.length;
  const totalCourses = mockData.courses.length;
  const enrollments = mockData.enrollments.length;

  content.innerHTML = `
    <div class="grid grid-2">
      <div class="card">
        <div class="card-header">
          <h2>System Snapshot</h2>
          <span class="pill">RUET CT</span>
        </div>
        <div class="stat-row"><span>Users</span><span>${totalUsers}</span></div>
        <div class="stat-row"><span>Courses</span><span>${totalCourses}</span></div>
        <div class="stat-row"><span>Enrollments</span><span>${enrollments}</span></div>
      </div>
      <div class="card">
        <div class="section-title">Quick Tips</div>
        <p class="muted">Use the Users tab to create students, teachers, and admins. Then create courses and finally enroll students in those courses.</p>
      </div>
    </div>
  `;
}

function renderAdminUsers() {
  if (!requireRole('admin-users')) return;
  setPageTitle('User Management');
  const content = document.getElementById('content-area');

  const rows = mockUsers
    .map(
      (u, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${u.name}</td>
        <td>${u.email}</td>
        <td>${u.role.toUpperCase()}</td>
        <td><span class="status-pill status-pill--active">Active</span></td>
      </tr>
    `,
    )
    .join('');

  content.innerHTML = `
    <div class="grid grid-2 mb-2">
      <div class="card">
        <div class="section-title">Create User</div>
        <form id="create-user-form">
          <div class="form-group">
            <label>Name</label>
            <input type="text" id="user-name" required />
          </div>
          <div class="form-group">
            <label>Email</label>
            <input type="email" id="user-email" required />
          </div>
          <div class="form-group">
            <label>Role</label>
            <select id="user-role-select" required>
              <option value="">Select role</option>
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div class="form-group">
            <label>Temporary Password</label>
            <input type="text" id="user-password" value="123456" />
          </div>
          <button type="submit" class="btn btn-primary btn-full">Create User</button>
          <div id="user-create-error" class="form-error"></div>
        </form>
      </div>
      <div class="card">
        <div class="section-title">Notes</div>
        <p class="muted">This demo keeps users in memory only. In a real system, creating a user would call a backend API and handle activation/deactivation states.</p>
      </div>
    </div>
    <div class="card">
      <div class="card-header">
        <h2>Existing Users</h2>
      </div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;

  document
    .getElementById('create-user-form')
    .addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('user-name').value.trim();
      const email = document.getElementById('user-email').value.trim();
      const role = document.getElementById('user-role-select').value;
      const password = document.getElementById('user-password').value.trim();
      const errorEl = document.getElementById('user-create-error');
      errorEl.textContent = '';

      if (!name || !email || !role || !password) {
        errorEl.textContent = 'All fields are required.';
        return;
      }

      fakeApi(() => {
        mockUsers.push({
          id: mockUsers.length + 1,
          name,
          email,
          role,
          password,
        });
      }).then(renderAdminUsers);
    });
}

function renderAdminCourses() {
  if (!requireRole('admin-courses')) return;
  setPageTitle('Course Management');
  const content = document.getElementById('content-area');

  const teacherOptions = mockUsers
    .filter((u) => u.role === 'teacher')
    .map((t) => `<option value="${t.id}">${t.name}</option>`)
    .join('');

  const rows = mockData.courses
    .map((c, idx) => {
      const names = (c.teachers || [])
        .map((id) => mockUsers.find((u) => u.id === id)?.name || 'Unknown')
        .join(', ');
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${c.id}</td>
          <td>${c.title}</td>
          <td>${c.semester}</td>
          <td>${names || '-'}</td>
        </tr>
      `;
    })
    .join('');

  content.innerHTML = `
    <div class="grid grid-2 mb-2">
      <div class="card">
        <div class="section-title">Create Course</div>
        <form id="create-course-form">
          <div class="form-group">
            <label>Course Code</label>
            <input type="text" id="course-code" placeholder="CSE-3101" required />
          </div>
          <div class="form-group">
            <label>Title</label>
            <input type="text" id="course-title" required />
          </div>
          <div class="form-group">
            <label>Semester</label>
            <input type="text" id="course-semester" placeholder="L3 T1" required />
          </div>
          <div class="form-group">
            <label>Teacher 1</label>
            <select id="course-teacher-1">
              <option value="">Select</option>
              ${teacherOptions}
            </select>
          </div>
          <div class="form-group">
            <label>Teacher 2 (optional)</label>
            <select id="course-teacher-2">
              <option value="">Select</option>
              ${teacherOptions}
            </select>
          </div>
          <button type="submit" class="btn btn-primary btn-full">Create Course</button>
          <div id="course-create-error" class="form-error"></div>
        </form>
      </div>
      <div class="card">
        <div class="section-title">Guideline</div>
        <p class="muted">A course can have up to 2 teachers. For co-taught courses, select two teachers. Otherwise only Teacher 1 is enough.</p>
      </div>
    </div>
    <div class="card">
      <div class="card-header">
        <h2>Existing Courses</h2>
      </div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Code</th>
              <th>Title</th>
              <th>Semester</th>
              <th>Teachers</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;

  document
    .getElementById('create-course-form')
    .addEventListener('submit', (e) => {
      e.preventDefault();
      const code = document.getElementById('course-code').value.trim();
      const title = document.getElementById('course-title').value.trim();
      const semester = document
        .getElementById('course-semester')
        .value.trim();
      const t1 = document.getElementById('course-teacher-1').value;
      const t2 = document.getElementById('course-teacher-2').value;
      const errorEl = document.getElementById('course-create-error');
      errorEl.textContent = '';

      if (!code || !title || !semester) {
        errorEl.textContent = 'Course code, title, and semester are required.';
        return;
      }

      const teachers = [t1, t2]
        .filter(Boolean)
        .map((id) => Number(id))
        .slice(0, 2);

      fakeApi(() => {
        mockData.courses.push({
          id: code,
          title,
          semester,
          teachers,
        });
      }).then(renderAdminCourses);
    });
}

function renderAdminEnrollments() {
  if (!requireRole('admin-enrollments')) return;
  setPageTitle('Enrollments');
  const content = document.getElementById('content-area');

  const studentOptions = mockUsers
    .filter((u) => u.role === 'student')
    .map((s) => `<option value="${s.id}">${s.name}</option>`)
    .join('');
  const courseOptions = mockData.courses
    .map((c) => `<option value="${c.id}">${c.id} - ${c.title}</option>`)
    .join('');

  const rows = mockData.enrollments
    .map((e, idx) => {
      const student = mockUsers.find((u) => u.id === e.studentId);
      const course = mockData.courses.find((c) => c.id === e.courseId);
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${student?.name || '-'}</td>
          <td>${student?.email || '-'}</td>
          <td>${course?.id || '-'}</td>
          <td>${course?.title || '-'}</td>
        </tr>
      `;
    })
    .join('');

  content.innerHTML = `
    <div class="grid grid-2 mb-2">
      <div class="card">
        <div class="section-title">Enroll Student</div>
        <form id="enroll-form">
          <div class="form-group">
            <label>Student</label>
            <select id="enroll-student" required>
              <option value="">Select</option>
              ${studentOptions}
            </select>
          </div>
          <div class="form-group">
            <label>Course</label>
            <select id="enroll-course" required>
              <option value="">Select</option>
              ${courseOptions}
            </select>
          </div>
          <button type="submit" class="btn btn-primary btn-full">Enroll</button>
          <div id="enroll-error" class="form-error"></div>
        </form>
      </div>
      <div class="card">
        <div class="section-title">Overview</div>
        <p class="muted">A student can be enrolled in multiple courses. Duplicate enrollments for the same course are blocked.</p>
      </div>
    </div>
    <div class="card">
      <div class="card-header">
        <h2>Current Enrollments</h2>
      </div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Student</th>
              <th>Email</th>
              <th>Course</th>
              <th>Title</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('enroll-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const sid = Number(document.getElementById('enroll-student').value);
    const cid = document.getElementById('enroll-course').value;
    const errorEl = document.getElementById('enroll-error');
    errorEl.textContent = '';

    if (!sid || !cid) {
      errorEl.textContent = 'Student and course are required.';
      return;
    }

    const exists = mockData.enrollments.some(
      (e) => e.studentId === sid && e.courseId === cid,
    );
    if (exists) {
      errorEl.textContent = 'This student is already enrolled in this course.';
      return;
    }

    fakeApi(() => {
      mockData.enrollments.push({ courseId: cid, studentId: sid });
    }).then(renderAdminEnrollments);
  });
}

// ==============================
// Navigation
// ==============================

function navigateTo(pageId) {
  if (!currentAuth) {
    showView('login');
    return;
  }

  if (!requireRole(pageId)) return;

  setActiveSidebar(pageId);

  const role = currentAuth.user.role;

  if (role === 'student') {
    if (pageId === 'student-dashboard') renderStudentDashboard();
  } else if (role === 'teacher') {
    if (pageId === 'teacher-dashboard') renderTeacherDashboard();
    if (pageId === 'teacher-course') renderTeacherDashboard();
  } else if (role === 'admin') {
    if (pageId === 'admin-dashboard') renderAdminDashboard();
    if (pageId === 'admin-users') renderAdminUsers();
    if (pageId === 'admin-courses') renderAdminCourses();
    if (pageId === 'admin-enrollments') renderAdminEnrollments();
  }
}

// ==============================
// Authentication
// ==============================

function handleLogin() {
  const form = document.getElementById('login-form');
  const errorEl = document.getElementById('login-error');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    errorEl.textContent = '';
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value.trim();
    if (!email || !password) {
      errorEl.textContent = 'Email and password are required.';
      return;
    }

    fakeApi(() => {
      const user = mockUsers.find(
        (u) => u.email === email && u.password === password,
      );
      if (!user) {
        throw new Error('Invalid credentials');
      }
      return user;
    })
      .then((user) => {
        currentAuth = saveAuth(user);
        showView('main');
        renderSidebar();
        if (user.role === 'student') navigateTo('student-dashboard');
        if (user.role === 'teacher') navigateTo('teacher-dashboard');
        if (user.role === 'admin') navigateTo('admin-dashboard');
      })
      .catch(() => {
        errorEl.textContent = 'Invalid email or password.';
      });
  });
}

function setupLogout() {
  document.getElementById('logout-btn').addEventListener('click', () => {
    autoLogout('');
  });
}

// ==============================
// Init
// ==============================

function init() {
  currentAuth = loadAuth();
  handleLogin();
  setupLogout();

  if (currentAuth) {
    showView('main');
    renderSidebar();
    const role = currentAuth.user.role;
    if (role === 'student') navigateTo('student-dashboard');
    if (role === 'teacher') navigateTo('teacher-dashboard');
    if (role === 'admin') navigateTo('admin-dashboard');
  } else {
    showView('login');
  }
}

document.addEventListener('DOMContentLoaded', init);

